import { MongoClient, type Db, type Collection, type Filter, type Sort } from 'mongodb';
import { generateId } from '../security/crypto.ts';

/**
 * MongoDB data layer.
 *
 * Documents keep the same field names the original SQL tables used (snake_case, `id` string,
 * ISO/`YYYY-MM-DD HH:MM:SS` timestamps, 0/1 flags) so the API responses stay identical.
 * Mongo's internal `_id` is never returned from these helpers.
 */
export type Row = Record<string, any>;

export type CollectionName =
  | 'users'
  | 'user_preferences'
  | 'sessions'
  | 'password_resets'
  | 'security_events'
  | 'notifications'
  | 'transactions'
  | 'budgets'
  | 'planner_items'
  | 'savings_goals'
  | 'savings_contributions'
  | 'banks'
  | 'banking_products'
  | 'product_revisions'
  | 'ai_conversations'
  | 'ai_messages'
  | 'learning_progress'
  | 'admin_audit_logs';

let client: MongoClient | null = null;
let database: Db | null = null;

/** Equivalent of SQLite datetime('now'): "YYYY-MM-DD HH:MM:SS" in UTC. */
export function nowStr(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

const HAS_UPDATED_AT = new Set<CollectionName>([
  'users',
  'user_preferences',
  'transactions',
  'budgets',
  'savings_goals',
  'banks',
  'banking_products',
  'ai_conversations',
]);

// Column defaults the SQL schema used to apply.
const DEFAULTS: Partial<Record<CollectionName, () => Row>> = {
  users: () => ({
    role: 'user',
    email_verified: 0,
    mfa_enabled: 0,
    mfa_secret: null,
    mfa_pending_secret: null,
    recovery_codes_json: null,
    failed_login_attempts: 0,
    locked_until: null,
    onboarding_completed: 0,
  }),
  user_preferences: () => ({
    user_type: 'student',
    living_situation: 'hostel',
    monthly_income_range: '5000-15000',
    budget_period: 'monthly',
    primary_goals_json: '["Emergency Fund","Monthly Discipline"]',
    currency: 'INR',
    notify_budget_alerts: 1,
    notify_savings_milestones: 1,
    notify_upcoming_payments: 1,
    notify_security_events: 1,
  }),
  sessions: () => ({ last_active_at: nowStr() }),
  notifications: () => ({ is_read: 0 }),
  transactions: () => ({
    payment_method: 'UPI',
    note: '',
    is_recurring: 0,
    recurrence_interval: null,
    idempotency_key: null,
  }),
  budgets: () => ({ alert_threshold_pct: 80 }),
  savings_goals: () => ({ category: 'Personal Purchase' }),
  savings_contributions: () => ({ note: '', contributed_at: nowStr() }),
  banks: () => ({ accent_color: '#0B1D33', verification_status: 'Recently verified' }),
  banking_products: () => ({
    zero_balance_available: 0,
    verification_status: 'Recently verified',
    approval_status: 'approved',
    is_published: 1,
    version: 1,
  }),
  ai_conversations: () => ({ context_product_ids_json: '[]' }),
};

export function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: number }).code === 11000);
}

export async function connectDatabase(): Promise<void> {
  if (database) return;
  const uri = process.env.MONGODB_URI?.trim() || 'mongodb://127.0.0.1:27017';
  if (process.env.NODE_ENV === 'production' && !process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required in production.');
  }
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  database = client.db(process.env.MONGODB_DB?.trim() || 'pennywise');
  await ensureIndexes();
}

export async function closeDatabase(): Promise<void> {
  await client?.close();
  client = null;
  database = null;
}

export function col(name: CollectionName): Collection<Row> {
  if (!database) throw new Error('Database is not connected yet.');
  return database.collection<Row>(name);
}

async function ensureIndexes(): Promise<void> {
  const defs: Array<[CollectionName, Record<string, 1 | -1>, Record<string, unknown>?]> = [
    ['users', { id: 1 }, { unique: true }],
    ['users', { email: 1 }, { unique: true }],
    ['user_preferences', { user_id: 1 }, { unique: true }],
    ['sessions', { id: 1 }, { unique: true }],
    ['sessions', { token_hash: 1 }, { unique: true }],
    ['sessions', { user_id: 1 }],
    ['password_resets', { token_hash: 1 }, { unique: true }],
    ['security_events', { user_id: 1, created_at: -1 }],
    ['notifications', { user_id: 1, created_at: -1 }],
    ['transactions', { id: 1 }, { unique: true }],
    ['transactions', { user_id: 1, date: -1 }],
    [
      'transactions',
      { user_id: 1, idempotency_key: 1 },
      { unique: true, partialFilterExpression: { idempotency_key: { $type: 'string' } } },
    ],
    ['budgets', { user_id: 1, month: 1, category: 1 }, { unique: true }],
    ['planner_items', { user_id: 1 }],
    ['savings_goals', { id: 1 }, { unique: true }],
    ['savings_goals', { user_id: 1 }],
    ['savings_contributions', { goal_id: 1, contributed_at: -1 }],
    ['banks', { id: 1 }, { unique: true }],
    ['banks', { slug: 1 }, { unique: true }],
    ['banking_products', { id: 1 }, { unique: true }],
    ['banking_products', { bank_id: 1, category: 1 }],
    ['product_revisions', { product_id: 1, version: -1 }],
    ['ai_conversations', { id: 1 }, { unique: true }],
    ['ai_conversations', { user_id: 1, updated_at: -1 }],
    ['ai_messages', { conversation_id: 1, created_at: 1 }],
    ['learning_progress', { user_id: 1, topic_slug: 1 }, { unique: true }],
    ['admin_audit_logs', { created_at: -1 }],
  ];
  for (const [name, keys, opts] of defs) {
    try {
      await col(name).createIndex(keys, opts);
    } catch (err) {
      console.warn(`[PennyWise] Could not create index on ${name}:`, (err as Error).message);
    }
  }
}

// ---------- small query helpers (all hide Mongo's _id) ----------

export async function insertOne(name: CollectionName, doc: Row): Promise<Row> {
  const now = nowStr();
  const full: Row = {
    id: doc.id ?? generateId(),
    ...(DEFAULTS[name]?.() ?? {}),
    ...doc,
  };
  full.id = doc.id ?? full.id;
  if (full.created_at === undefined) full.created_at = now;
  if (HAS_UPDATED_AT.has(name) && full.updated_at === undefined) full.updated_at = now;
  await col(name).insertOne({ ...full });
  return full;
}

export async function insertMany(name: CollectionName, docs: Row[]): Promise<void> {
  for (const d of docs) await insertOne(name, d);
}

export async function findOne(name: CollectionName, filter: Filter<Row>): Promise<Row | null> {
  return (await col(name).findOne(filter, { projection: { _id: 0 } })) as Row | null;
}

export async function findMany(
  name: CollectionName,
  filter: Filter<Row> = {},
  opts: { sort?: Sort; limit?: number } = {}
): Promise<Row[]> {
  let cursor = col(name).find(filter, { projection: { _id: 0 } });
  if (opts.sort) cursor = cursor.sort(opts.sort);
  if (opts.limit) cursor = cursor.limit(opts.limit);
  return (await cursor.toArray()) as Row[];
}

export async function countDocs(name: CollectionName, filter: Filter<Row> = {}): Promise<number> {
  return col(name).countDocuments(filter);
}

/** $set fields on the first matching doc; returns number of matched docs (0 or 1). */
export async function updateOne(
  name: CollectionName,
  filter: Filter<Row>,
  set: Row
): Promise<number> {
  const patch: Row = { ...set };
  if (HAS_UPDATED_AT.has(name) && patch.updated_at === undefined) patch.updated_at = nowStr();
  const res = await col(name).updateOne(filter, { $set: patch });
  return res.matchedCount;
}

export async function updateMany(
  name: CollectionName,
  filter: Filter<Row>,
  set: Row
): Promise<number> {
  const res = await col(name).updateMany(filter, { $set: set });
  return res.matchedCount;
}

export async function deleteMany(name: CollectionName, filter: Filter<Row>): Promise<number> {
  const res = await col(name).deleteMany(filter);
  return res.deletedCount;
}

export async function deleteOne(name: CollectionName, filter: Filter<Row>): Promise<number> {
  const res = await col(name).deleteOne(filter);
  return res.deletedCount;
}

// ---------- cascades (replace SQL ON DELETE CASCADE) ----------

export async function deleteConversationCascade(filter: Filter<Row>): Promise<void> {
  const convs = await findMany('ai_conversations', filter);
  const ids = convs.map((c) => c.id);
  if (ids.length === 0) return;
  await deleteMany('ai_messages', { conversation_id: { $in: ids } });
  await deleteMany('ai_conversations', { id: { $in: ids } });
}

export async function deleteGoalCascade(filter: Filter<Row>): Promise<void> {
  const goals = await findMany('savings_goals', filter);
  const ids = goals.map((g) => g.id);
  if (ids.length === 0) return;
  await deleteMany('savings_contributions', { goal_id: { $in: ids } });
  await deleteMany('savings_goals', { id: { $in: ids } });
}

export async function deleteUserCascade(userId: string): Promise<void> {
  await deleteConversationCascade({ user_id: userId });
  await deleteGoalCascade({ user_id: userId });
  for (const name of [
    'user_preferences',
    'sessions',
    'password_resets',
    'security_events',
    'notifications',
    'transactions',
    'budgets',
    'planner_items',
    'learning_progress',
    'ai_messages',
  ] as CollectionName[]) {
    await deleteMany(name, { user_id: userId });
  }
  await deleteMany('admin_audit_logs', { admin_user_id: userId });
  await deleteOne('users', { id: userId });
}

// ---------- shared in-memory aggregation helper ----------

/** Month key (YYYY-MM) filter for the string `date` field. */
export function monthFilter(month: string): Filter<Row> {
  return { date: { $regex: `^${month}-` } };
}
