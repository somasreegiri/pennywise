import { findMany, findOne } from '../db/database.ts';
import { attachBanks, PUBLISHED_APPROVED, sortRows } from '../db/bankingQueries.ts';
import { createRouter } from '../utils/asyncRouter.ts';

const router = createRouter();

// Public verified Indian Banking Hub catalog (read-only for ordinary users)
router.get('/', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const classification =
    typeof req.query.classification === 'string' &&
    ['Public Sector', 'Private Sector'].includes(req.query.classification)
      ? req.query.classification
      : null;

  const filter: Record<string, unknown> = {};
  if (classification) filter.classification = classification;

  let banks = await findMany('banks', filter);
  if (search) {
    banks = banks.filter(
      (b) =>
        String(b.name).toLowerCase().includes(search) ||
        String(b.short_code).toLowerCase().includes(search) ||
        String(b.description).toLowerCase().includes(search)
    );
  }

  const products = await findMany('banking_products', { ...PUBLISHED_APPROVED });
  const counts = new Map<string, { product_count: number; zero_balance_count: number }>();
  for (const p of products) {
    const c = counts.get(p.bank_id) ?? { product_count: 0, zero_balance_count: 0 };
    c.product_count += 1;
    if (p.zero_balance_available === 1) c.zero_balance_count += 1;
    counts.set(p.bank_id, c);
  }
  banks = sortRows(
    banks.map((b) => ({
      ...b,
      product_count: counts.get(b.id)?.product_count ?? 0,
      zero_balance_count: counts.get(b.id)?.zero_balance_count ?? 0,
    })),
    'name'
  );

  res.json({ banks });
});

router.get('/products', async (req, res) => {
  const bankId = typeof req.query.bankId === 'string' ? req.query.bankId : null;
  const category = typeof req.query.category === 'string' ? req.query.category : null;
  const zeroBalanceOnly = req.query.zeroBalance === 'true';

  const filter: Record<string, unknown> = { ...PUBLISHED_APPROVED };
  if (bankId) filter.bank_id = bankId;
  if (category && category !== 'All') filter.category = category;
  if (zeroBalanceOnly) filter.zero_balance_available = 1;

  const products = sortRows(
    await attachBanks(await findMany('banking_products', filter)),
    'bank_name',
    'category',
    'name'
  );

  res.json({ products });
});

router.get('/products/:id', async (req, res) => {
  const productId = String(req.params.id);
  const base = await findOne('banking_products', { id: productId, ...PUBLISHED_APPROVED });
  const product = base ? (await attachBanks([base]))[0] : undefined;

  if (!product) {
    res.status(404).json({ error: 'Banking product not found.' });
    return;
  }

  const revisions = (
    await findMany('product_revisions', { product_id: productId }, { sort: { version: -1 }, limit: 10 })
  ).map((r) => ({
    id: r.id,
    version: r.version,
    change_summary: r.change_summary,
    changed_by: r.changed_by,
    approved_by: r.approved_by ?? null,
    created_at: r.created_at,
  }));

  res.json({ product, revisions });
});

// Bank Comparison Engine: compares equivalent approved products and explains trade-offs transparently
router.get('/compare', async (req, res) => {
  const idsRaw = typeof req.query.ids === 'string' ? req.query.ids : '';
  const ids = idsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);

  if (ids.length < 2) {
    res.status(400).json({ error: 'Select at least 2 banking products to compare.' });
    return;
  }

  const products = await attachBanks(
    await findMany('banking_products', { ...PUBLISHED_APPROVED, id: { $in: ids } })
  );

  const categories = new Set(products.map((p) => p.category));
  const comparableWarning =
    categories.size > 1
      ? 'Selected products belong to different service categories. Compare equivalent categories (e.g., Savings vs Savings) for an apples-to-apples evaluation.'
      : null;

  const tradeOffs: string[] = [];
  const zeroBalCount = products.filter((p) => Number(p.zero_balance_available) === 1).length;
  if (zeroBalCount > 0 && zeroBalCount < products.length) {
    const zbNames = products
      .filter((p) => Number(p.zero_balance_available) === 1)
      .map((p) => `${p.bank_short_code} ${p.name}`)
      .join(', ');
    tradeOffs.push(
      `Zero-balance protection: ${zbNames} offer ₹0 minimum balance options, reducing penalty risk for students with low or irregular balances compared to AMB-based alternatives.`
    );
  }
  const reviewDueProducts = products.filter((p) => p.verification_status !== 'Recently verified');
  if (reviewDueProducts.length > 0) {
    tradeOffs.push(
      `Verification freshness notice: ${reviewDueProducts.map((p) => p.name).join(', ')} are flagged "${reviewDueProducts[0].verification_status}". Confirm latest fees and interest rates directly via the official bank link.`
    );
  }
  tradeOffs.push(
    'PennyWise intentionally avoids arbitrary ranking scores. Weigh minimum balance risk, annual debit card fees, digital banking usability, and branch accessibility based on your monthly allowance.'
  );

  res.json({
    products,
    comparableWarning,
    tradeOffs,
  });
});

export default router;
