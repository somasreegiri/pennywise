import { z } from 'zod';
import {
  countDocs,
  findMany,
  findOne,
  insertOne,
  isDuplicateKeyError,
  updateOne,
} from '../db/database.ts';
import { attachBanks, pick } from '../db/bankingQueries.ts';
import { createRouter } from '../utils/asyncRouter.ts';
import { generateId, isValidHttpUrl } from '../security/crypto.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';

const router = createRouter();
router.use(requireAuth, requireAdmin);

async function logAdminAudit(
  adminUserId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {}
) {
  await insertOne('admin_audit_logs', {
    admin_user_id: adminUserId,
    action,
    target_type: targetType,
    target_id: targetId,
    details_json: JSON.stringify(details),
  });
}

router.get('/overview', async (req, res) => {
  const banksCount = await countDocs('banks');
  const productsCount = await countDocs('banking_products');
  const reviewDueCount = await countDocs('banking_products', {
    verification_status: { $in: ['Review due', 'Outdated', 'Unverified'] },
  });
  const usersCount = await countDocs('users');

  // Notice: strictly non-financial user directory metadata only (never exposes private user transactions/balances)
  const users = (await findMany('users', {}, { sort: { created_at: -1 }, limit: 50 })).map((u) =>
    pick(u, ['id', 'email', 'full_name', 'role', 'mfa_enabled', 'created_at'])
  );

  const logs = await findMany('admin_audit_logs', {}, { sort: { created_at: -1, _id: -1 }, limit: 40 });
  const adminIds = [...new Set(logs.map((l) => l.admin_user_id))];
  const admins = adminIds.length ? await findMany('users', { id: { $in: adminIds } }) : [];
  const adminEmail = new Map(admins.map((a) => [a.id, a.email]));
  const auditLogs = logs
    .filter((l) => adminEmail.has(l.admin_user_id)) // inner-join semantics
    .map((l) => ({
      ...pick(l, ['id', 'action', 'target_type', 'target_id', 'details_json', 'created_at']),
      admin_email: adminEmail.get(l.admin_user_id),
    }));

  const products = (await attachBanks(await findMany('banking_products'))).sort((a, b) => {
    const pa = a.verification_status !== 'Recently verified' ? 0 : 1;
    const pb = b.verification_status !== 'Recently verified' ? 0 : 1;
    return pa - pb || String(b.updated_at).localeCompare(String(a.updated_at));
  });

  const banks = (await findMany('banks')).sort((a, b) => String(a.name).localeCompare(String(b.name)));

  res.json({
    metrics: { banksCount, productsCount, reviewDueCount, usersCount },
    banks,
    products,
    users,
    auditLogs,
  });
});

const bankSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/).min(2).max(40),
  name: z.string().trim().min(2).max(100),
  shortCode: z.string().trim().toUpperCase().min(2).max(12),
  classification: z.enum(['Public Sector', 'Private Sector']),
  description: z.string().trim().min(10).max(500),
  officialWebsite: z.string().trim().refine(isValidHttpUrl, 'Must be a valid public https/http URL.'),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#0B1D33'),
});

router.post('/banks', async (req, res) => {
  const parsed = bankSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid bank details.' });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  try {
    await insertOne('banks', {
      id,
      slug: d.slug,
      name: d.name,
      short_code: d.shortCode,
      classification: d.classification,
      description: d.description,
      official_website: d.officialWebsite,
      accent_color: d.accentColor,
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      res.status(409).json({ error: 'A bank with that slug already exists.' });
      return;
    }
    throw err;
  }
  await logAdminAudit(req.user!.id, 'bank_created', 'bank', id, { name: d.name });
  res.status(201).json({ id });
});

const productSchema = z.object({
  bankId: z.string().min(1),
  name: z.string().trim().min(3).max(140),
  category: z.enum([
    'Savings Accounts',
    'Debit & Credit Cards',
    'Loans & Education Loans',
    'Deposits & Savings Schemes',
    'Digital Banking',
    'Student Benefits',
  ]),
  variant: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(1000),
  eligibility: z.string().trim().max(500).nullable().optional(),
  minimumBalanceOrDeposit: z.string().trim().max(250).nullable().optional(),
  zeroBalanceAvailable: z.boolean().default(false),
  interestRate: z.string().trim().max(300).nullable().optional(),
  feesAndCharges: z.string().trim().max(500).nullable().optional(),
  debitCardConditions: z.string().trim().max(500).nullable().optional(),
  applicableConditions: z.string().trim().max(600).nullable().optional(),
  studentBenefitsSummary: z.string().trim().max(500).nullable().optional(),
  officialSourceUrl: z
    .string()
    .trim()
    .refine(isValidHttpUrl, 'Official source URL must be a valid public HTTP/HTTPS link.'),
  sourceDocumentLabel: z.string().trim().max(150).nullable().optional(),
  verificationStatus: z.enum(['Recently verified', 'Review due', 'Outdated', 'Unverified']),
  isPublished: z.boolean().default(true),
  changeSummary: z.string().trim().min(4).max(240),
});

router.post('/products', async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product record.' });
    return;
  }

  const d = parsed.data;
  const id = generateId();
  const today = new Date().toISOString().slice(0, 10);
  const nextReview = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  await insertOne('banking_products', {
    id,
    bank_id: d.bankId,
    name: d.name,
    category: d.category,
    variant: d.variant,
    description: d.description,
    eligibility: d.eligibility ?? null,
    minimum_balance_or_deposit: d.minimumBalanceOrDeposit ?? null,
    zero_balance_available: d.zeroBalanceAvailable ? 1 : 0,
    interest_rate: d.interestRate ?? null,
    fees_and_charges: d.feesAndCharges ?? null,
    debit_card_conditions: d.debitCardConditions ?? null,
    applicable_conditions: d.applicableConditions ?? null,
    student_benefits_summary: d.studentBenefitsSummary ?? null,
    effective_date: today,
    official_source_url: d.officialSourceUrl,
    source_document_label: d.sourceDocumentLabel ?? null,
    last_verified_date: today,
    next_review_date: nextReview,
    verification_status: d.verificationStatus,
    approval_status: 'approved',
    is_published: d.isPublished ? 1 : 0,
    version: 1,
    updated_by: req.user!.email,
    approved_by: req.user!.email,
  });

  await insertOne('product_revisions', {
    product_id: id,
    version: 1,
    snapshot_json: JSON.stringify(d),
    change_summary: d.changeSummary,
    changed_by: req.user!.email,
    approved_by: req.user!.email,
  });

  await logAdminAudit(req.user!.id, 'product_created', 'banking_product', id, {
    name: d.name,
    changeSummary: d.changeSummary,
  });

  res.status(201).json({ id });
});

// Versioned update: never silently overwrites published data—increments version & stores snapshot
router.put('/products/:id', async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product update.' });
    return;
  }

  const productId = String(req.params.id);
  const existing = await findOne('banking_products', { id: productId });

  if (!existing) {
    res.status(404).json({ error: 'Banking product not found.' });
    return;
  }

  const d = parsed.data;
  const newVersion = existing.version + 1;
  const today = new Date().toISOString().slice(0, 10);
  const nextReview = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  await updateOne('banking_products', { id: productId }, {
    bank_id: d.bankId,
    name: d.name,
    category: d.category,
    variant: d.variant,
    description: d.description,
    eligibility: d.eligibility ?? null,
    minimum_balance_or_deposit: d.minimumBalanceOrDeposit ?? null,
    zero_balance_available: d.zeroBalanceAvailable ? 1 : 0,
    interest_rate: d.interestRate ?? null,
    fees_and_charges: d.feesAndCharges ?? null,
    debit_card_conditions: d.debitCardConditions ?? null,
    applicable_conditions: d.applicableConditions ?? null,
    student_benefits_summary: d.studentBenefitsSummary ?? null,
    official_source_url: d.officialSourceUrl,
    source_document_label: d.sourceDocumentLabel ?? null,
    last_verified_date: today,
    next_review_date: nextReview,
    verification_status: d.verificationStatus,
    is_published: d.isPublished ? 1 : 0,
    version: newVersion,
    updated_by: req.user!.email,
    approved_by: req.user!.email,
  });

  await insertOne('product_revisions', {
    product_id: productId,
    version: newVersion,
    snapshot_json: JSON.stringify(d),
    change_summary: d.changeSummary,
    changed_by: req.user!.email,
    approved_by: req.user!.email,
  });

  await logAdminAudit(req.user!.id, 'product_updated_versioned', 'banking_product', productId, {
    version: newVersion,
    changeSummary: d.changeSummary,
    verificationStatus: d.verificationStatus,
  });

  res.json({ ok: true, version: newVersion });
});

router.post('/products/:id/verify', async (req, res) => {
  const schema = z.object({
    verificationStatus: z.enum(['Recently verified', 'Review due', 'Outdated', 'Unverified']),
    isPublished: z.boolean().optional(),
    note: z.string().trim().min(3).max(200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid status and verification note.' });
    return;
  }

  const productId = String(req.params.id);
  const existing = await findOne('banking_products', { id: productId });

  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const nextVersion = Number(existing.version) + 1;
  const today = new Date().toISOString().slice(0, 10);
  const nextReview = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  await updateOne('banking_products', { id: productId }, {
    verification_status: parsed.data.verificationStatus,
    ...(typeof parsed.data.isPublished === 'boolean'
      ? { is_published: parsed.data.isPublished ? 1 : 0 }
      : {}),
    last_verified_date: today,
    next_review_date: nextReview,
    version: nextVersion,
    approved_by: req.user!.email,
  });

  await insertOne('product_revisions', {
    product_id: productId,
    version: nextVersion,
    snapshot_json: JSON.stringify({ verificationStatus: parsed.data.verificationStatus }),
    change_summary: `Verification lifecycle update: ${parsed.data.note}`,
    changed_by: req.user!.email,
    approved_by: req.user!.email,
  });

  await logAdminAudit(req.user!.id, 'product_verification_updated', 'banking_product', productId, {
    status: parsed.data.verificationStatus,
    note: parsed.data.note,
  });

  res.json({ ok: true });
});

router.put('/users/:id/role', async (req, res) => {
  if (req.user!.role !== 'super_admin') {
    res.status(403).json({ error: 'Only a Super Administrator can update user roles.' });
    return;
  }
  const schema = z.object({ role: z.enum(['user', 'banking_reviewer', 'super_admin']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid role.' });
    return;
  }
  const targetUserId = String(req.params.id);
  await updateOne('users', { id: targetUserId }, { role: parsed.data.role });
  await logAdminAudit(req.user!.id, 'user_role_updated', 'user', targetUserId, {
    newRole: parsed.data.role,
  });
  res.json({ ok: true });
});

export default router;
