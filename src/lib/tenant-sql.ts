/**
 * One database, many restaurants. Tables with a tenant_id can only be reached naming the restaurant:
 * write `{T}` where its id goes (it is sent as a normal parameter). Pure, so it can be tested.
 */
export const TENANT_TABLES = [
  'user_roles', 'team_invites', 'categories', 'menu_items', 'menu_stock', 'site_settings', 'orders', 'subscriptions', 'payments', 'counters',
  'cash_sessions', 'receipts', 'table_tabs', 'kitchen_alerts', 'einvoices', 'courier_settlements', 'branches', 'media', 'commissions', 'commission_cuts', 'payment_proofs',
] as const;
/** Children reached only by the id of a parent row that was already filtered. */
export const CHILD_TABLES = ['order_items', 'receipt_payments'] as const;
const USED = new RegExp(`\\b(?:from|join|into|update)\\s+(?:${[...TENANT_TABLES].join('|')})\\b`, 'gi');
/** Written on purpose in SuperAdmin and webhook queries that look at every restaurant. */
export const ALL = '/*all-tenants*/';

type Val = string | number | boolean | null;
export function bindTenant(sql: string, values: Val[], current: () => number): { sql: string; values: Val[] } {
  const marks = sql.split('{T}').length - 1;
  if (!marks) {
    if (!sql.startsWith(ALL) && new RegExp(USED).test(sql)) throw new Error('Consulta sin restaurante');
    return { sql, values };
  }
  const id = current();
  const out: Val[] = [];
  let n = 0;
  const text = sql.replace(/\{T\}|\?/g, (m) => { out.push(m === '?' ? values[n++] ?? null : id); return '?'; });
  if (n !== values.length) throw new Error('Parámetros de consulta incompletos');
  return { sql: text, values: out };
}
