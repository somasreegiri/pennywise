import { findMany, type Row } from './database.ts';

export const PUBLISHED_APPROVED = { is_published: 1, approval_status: 'approved' } as const;

/** Adds the joined bank columns the SQL JOIN used to provide. */
export async function attachBanks(products: Row[]): Promise<Row[]> {
  if (products.length === 0) return [];
  const bankIds = [...new Set(products.map((p) => p.bank_id))];
  const banks = await findMany('banks', { id: { $in: bankIds } });
  const byId = new Map(banks.map((b) => [b.id, b]));
  const out: Row[] = [];
  for (const p of products) {
    const b = byId.get(p.bank_id);
    if (!b) continue; // inner-join semantics
    out.push({
      ...p,
      bank_name: b.name,
      bank_short_code: b.short_code,
      short_code: b.short_code,
      bank_classification: b.classification,
      classification: b.classification,
      bank_website: b.official_website,
    });
  }
  return out;
}

export function pick(row: Row, keys: string[]): Row {
  const out: Row = {};
  for (const k of keys) out[k] = row[k] ?? null;
  return out;
}

const cmp = (a: unknown, b: unknown) => String(a ?? '').localeCompare(String(b ?? ''));

export function sortRows(rows: Row[], ...keys: string[]): Row[] {
  return rows.sort((a, b) => {
    for (const k of keys) {
      const c = cmp(a[k], b[k]);
      if (c !== 0) return c;
    }
    return 0;
  });
}
