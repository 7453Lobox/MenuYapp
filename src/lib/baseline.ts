/** Before and after MenuyApp, with real orders and what the restaurant told us about its previous month. Pure. */
export type Baseline = { orders: number; ticket: number; commission: number; how: string; at: string };
export type Usage = { days: number; orders30: number; sales30: number; first: number; firstSales: number; firstDays: number };
export type Compare = { source: 'dato' | 'inicio' | 'falta' | 'pronto'; before: { orders: number; sales: number; ticket: number } | null; after: { orders: number; sales: number; ticket: number }; orders: number | null; sales: number | null; ticket: number | null; saved: number | null };
export function normalizeBaseline(v: unknown): Baseline | null {
  const o = (v && typeof v === 'object' ? v : null) as Record<string, unknown> | null;
  const n = (k: string, max: number) => { const x = Number(o?.[k]); return Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x * 100) / 100) : 0; };
  return o && n('orders', 1e6) > 0 ? { orders: Math.round(n('orders', 1e6)), ticket: n('ticket', 1e8), commission: n('commission', 60), how: String(o['how'] ?? '').slice(0, 60), at: String(o['at'] ?? '').slice(0, 10) } : null;
}
const pct = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
const avg = (sales: number, n: number) => (n ? Math.round(sales / n) : 0);
/** Everything as a month of 30 days. With no previous data, the restaurant's own first month is the starting point. */
export function compare(b: Baseline | null, u: Usage): Compare {
  // A restaurant with less than a month is shown at its rhythm so far, never less than a week.
  const span = Math.min(30, Math.max(7, u.days)), k = 30 / span;
  const after = { orders: Math.round(u.orders30 * k), sales: Math.round(u.sales30 * k), ticket: avg(u.sales30, u.orders30) };
  const none = { after, orders: null, sales: null, ticket: null, saved: null };
  let before: Compare['before'] = null, source: Compare['source'] = 'falta';
  if (b) { source = 'dato'; before = { orders: b.orders, sales: Math.round(b.orders * b.ticket), ticket: b.ticket }; }
  else if (u.days >= 60 && u.first > 0) { source = 'inicio'; before = { orders: u.first, sales: u.firstSales, ticket: avg(u.firstSales, u.first) }; }
  if (!before) return { source, before, ...none };
  if (u.days < 7 || !u.orders30) return { source: b ? 'pronto' : source, before, ...none };
  return { source, before, after, orders: pct(after.orders, before.orders), sales: pct(after.sales, before.sales), ticket: pct(after.ticket, before.ticket), saved: b?.commission ? Math.round((after.sales * b.commission) / 100) : null };
}
