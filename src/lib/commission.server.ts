/**
 * Commission ledger. Every dish ordered is already counted by the orders themselves; when a restaurant has the commission on,
 * each order leaves one fixed line with the rule of that moment, a cancelled order leaves its return, and each month is closed by itself.
 */
import { randomUUID } from 'node:crypto';
import { country, type Currency } from './country';
import { commissionOf, DEFAULT_RULE, LATE_HOURS, MAX_DISH, monthName, normalizeRule, normalizeTenantRule, ruleText, type Cut, type Rule, type Sum, type TenantRule } from './commission';
import { database, rows } from './db.server';
import { findTenant, tenant, withTenant, type Tenant } from './tenant.server';
import { dayIn, zoneTime } from './zone';

const parse = (v: string | null | undefined): unknown => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const sql = (d: Date) => d.toISOString().slice(0, 23).replace('T', ' ');
const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
const LINES = '(SELECT i.order_id,SUM(i.quantity) AS dishes,SUM(i.line_total) AS base FROM order_items i JOIN orders o2 ON o2.id=i.order_id WHERE o2.tenant_id={T} AND o2.created_at>=? GROUP BY i.order_id)';
/** Which orders count. `at` limits them so nothing before the start is charged. */
const counts = (r: Pick<Rule, 'waiter' | 'late'>) => `o.is_demo=0${r.waiter ? '' : " AND o.source='web'"} AND (o.status='confirmed'${r.late ? ` OR (o.status='pending' AND o.created_at<DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${LATE_HOURS} HOUR))` : ''})`;

export async function generalRule(): Promise<Rule> { const [r] = await rows<{ value: string }>(database(), "SELECT value FROM platform_settings WHERE `key`='commission'"); return normalizeRule(parse(r?.value)); }
const ownRule = async (): Promise<TenantRule> => { const [r] = await rows<{ value: string }>(database(), "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='commission'"); return normalizeTenantRule(parse(r?.value)); };
const saveOwn = (r: TenantRule) => database().execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'commission',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(r)]);
const monthStart = (t: Tenant) => { const tz = country(t.country).tz, ym = dayIn(new Date(), tz).slice(0, 7); return { ym, at: zoneTime(`${ym}-01`, 0, 0, tz) }; };
const before = (ym: string) => { const d = new Date(`${ym}-15T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

/** Writes what is missing for the restaurant in view. Repeating it changes nothing. */
async function syncHere() {
  const db = database(), t = tenant(), r = await ownRule();
  if (r.on && r.since) {
    const since = sql(new Date(r.since));
    const list = await rows<{ id: string; code: string | null; at: Date; dishes: number; base: number }>(db, `SELECT o.id,o.code,o.created_at AS at,x.dishes,x.base FROM orders o JOIN ${LINES} x ON x.order_id=o.id
      LEFT JOIN commissions c ON c.tenant_id=o.tenant_id AND c.order_id=o.id AND c.kind='charge' WHERE o.tenant_id={T} AND o.created_at>=? AND c.id IS NULL AND ${counts(r)} ORDER BY o.created_at LIMIT 5000`, [since, since]);
    for (const o of list) await db.execute("INSERT IGNORE INTO commissions(tenant_id,order_id,kind,at,code,dishes,base,rule,rate,amount) VALUES ({T},?,'charge',?,?,?,?,?,?,?)", [o.id, sql(new Date(o.at)), o.code ?? '', Number(o.dishes), Number(o.base), r.kind, r.rate, commissionOf(r, Number(o.dishes), Number(o.base))]);
  }
  // Returns are written even when it is off: what was charged and then cancelled goes back.
  await db.execute(`INSERT IGNORE INTO commissions(tenant_id,order_id,kind,at,code,dishes,base,rule,rate,amount) SELECT c.tenant_id,c.order_id,'refund',UTC_TIMESTAMP(3),c.code,-c.dishes,-c.base,c.rule,c.rate,-c.amount
    FROM commissions c JOIN orders o ON o.id=c.order_id AND o.tenant_id=c.tenant_id WHERE c.tenant_id={T} AND c.kind='charge' AND o.status='cancelled'`);
  await db.execute("DELETE f FROM commissions f JOIN orders o ON o.id=f.order_id AND o.tenant_id=f.tenant_id WHERE f.tenant_id={T} AND f.kind='refund' AND f.cut_id IS NULL AND o.status='confirmed'");
  // The month that ended is closed once. What arrives late goes in the next one.
  const m = monthStart(t), period = before(m.ym), conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [done] = await rows(conn, 'SELECT id FROM commission_cuts WHERE tenant_id={T} AND period=? FOR UPDATE', [period]);
    if (!done) {
      const list = await rows<{ id: number; kind: string; dishes: number; base: number; amount: number }>(conn, 'SELECT id,kind,dishes,base,amount FROM commissions WHERE tenant_id={T} AND cut_id IS NULL AND at<? FOR UPDATE', [sql(m.at)]);
      const s = add(list);
      if (s.amount > 0) {
        const id = randomUUID();
        await conn.execute('INSERT INTO commission_cuts(tenant_id,id,period,orders,dishes,base,amount) VALUES ({T},?,?,?,?,?,?)', [id, period, s.orders, s.dishes, s.base, s.amount]);
        await conn.execute('UPDATE commissions SET cut_id=? WHERE tenant_id={T} AND cut_id IS NULL AND at<?', [id, sql(m.at)]);
      }
    }
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}
const add = (list: { kind: string; dishes: number; base: number; amount: number }[]): Sum => list.reduce((s, x) => ({ orders: s.orders + (x.kind === 'charge' ? 1 : -1), dishes: s.dishes + Number(x.dishes), base: s.base + Number(x.base), amount: s.amount + Number(x.amount) }), { orders: 0, dishes: 0, base: 0, amount: 0 });

let busy: Promise<unknown> = Promise.resolve();
/** One at a time: two windows open must not write the same month twice. */
const inLine = <T,>(fn: () => Promise<T>): Promise<T> => { const p = busy.catch(() => undefined).then(fn); busy = p; return p; };
export const syncOne = (t: Tenant) => inLine(() => withTenant(t, syncHere));
export async function syncAll() {
  const list = await rows<{ slug: string }>(database(), "/*all-tenants*/ SELECT t.slug FROM tenants t WHERE EXISTS(SELECT 1 FROM commissions c WHERE c.tenant_id=t.id) OR EXISTS(SELECT 1 FROM site_settings s WHERE s.tenant_id=t.id AND s.`key`='commission' AND s.value LIKE '%\"on\":true%')");
  for (const { slug } of list) { const t = await findTenant(slug); if (t) await syncOne(t); }
}
const g = globalThis as { __myCommission?: ReturnType<typeof setInterval> };
/** Every ten minutes, so months are closed even if nobody opens the panel. */
export function startCommissions() {
  if (g.__myCommission || !process.env['MYSQL_URL']) return;
  g.__myCommission = setInterval(() => { void syncAll().catch(() => console.error('Comisiones: no se pudo poner al día')); }, 10 * 60_000); g.__myCommission.unref();
}

/* ---------------- what the panels see ---------------- */
type CutRow = Omit<Cut, 'at' | 'paidAt'> & { at: Date; paidAt: Date | null };
const CUT = 'c.id,c.period,c.orders,c.dishes,c.base,c.amount,c.status,c.created_at AS at,c.paid_at AS paidAt';
const cut = <T extends CutRow>(c: T) => ({ ...c, orders: Number(c.orders), dishes: Number(c.dishes), base: Number(c.base), amount: Number(c.amount), at: iso(c.at)!, paidAt: iso(c.paidAt) });
/** For the owner: nothing when it was never on. */
export async function mine(): Promise<{ on: boolean; currency: string; text: string; since: string; month: Sum; cuts: Cut[] } | null> {
  const db = database(), r = await ownRule(), t = tenant(), cuts = (await rows<CutRow>(db, `SELECT ${CUT} FROM commission_cuts c WHERE c.tenant_id={T} ORDER BY c.period DESC LIMIT 24`)).map(cut);
  if (!r.on && !cuts.length) return null;
  await syncOne(t);
  const open = await rows<{ kind: string; dishes: number; base: number; amount: number }>(db, 'SELECT kind,dishes,base,amount FROM commissions WHERE tenant_id={T} AND cut_id IS NULL');
  return { on: r.on, currency: t.currency, text: ruleText(r, t.currency as Currency), since: r.since, month: add(open), cuts };
}
export type CommissionRow = { slug: string; name: string; currency: string; rule: TenantRule; last30: Sum & { /** What the general rule would have given. */ would: number }; open: Sum };
export async function overview() {
  await syncAll();
  const db = database(), general = await generalRule(), day30 = sql(new Date(Date.now() - 30 * 86_400_000));
  const [list, use, open, cuts] = await Promise.all([
    rows<{ id: number; slug: string; name: string; currency: string; rule: string | null }>(db, "/*all-tenants*/ SELECT t.id,t.slug,t.name,t.currency,(SELECT value FROM site_settings s WHERE s.tenant_id=t.id AND s.`key`='commission') AS rule FROM tenants t WHERE t.is_demo=0 AND t.status='active' ORDER BY t.name LIMIT 2000"),
    // The simulation uses the same orders and rounds order by order, like the real one.
    rows<{ tenant_id: number; orders: number; dishes: number; base: number; would: number }>(db, `/*all-tenants*/ SELECT y.tenant_id,COUNT(*) AS orders,SUM(y.dishes) AS dishes,SUM(y.base) AS base,SUM(${general.kind === 'percent' ? 'ROUND(y.base*?/10000)' : 'y.dishes*?'}) AS would FROM
      (SELECT o.tenant_id,o.id,SUM(i.quantity) AS dishes,SUM(i.line_total) AS base FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.created_at>=? AND ${counts(general)} GROUP BY o.tenant_id,o.id) y GROUP BY y.tenant_id`, [general.rate, day30]),
    rows<{ tenant_id: number; orders: number; dishes: number; base: number; amount: number }>(db, "/*all-tenants*/ SELECT tenant_id,SUM(IF(kind='charge',1,-1)) AS orders,SUM(dishes) AS dishes,SUM(base) AS base,SUM(amount) AS amount FROM commissions WHERE cut_id IS NULL GROUP BY tenant_id"),
    rows<CutRow & { slug: string; name: string; currency: string }>(db, `/*all-tenants*/ SELECT ${CUT},t.slug,t.name,t.currency FROM commission_cuts c JOIN tenants t ON t.id=c.tenant_id ORDER BY c.period DESC,t.name LIMIT 1000`),
  ]);
  const zero = { orders: 0, dishes: 0, base: 0, amount: 0 }, num = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v)])) as { [K in keyof T]: number };
  return {
    general, cuts: cuts.map(cut),
    list: list.map((t): CommissionRow => {
      const u = use.find((x) => x.tenant_id === t.id), o = open.find((x) => x.tenant_id === t.id), same = general.kind === 'percent' || t.currency === 'COP', n = u ? num(u) : null;
      return { slug: t.slug, name: t.name, currency: t.currency, rule: normalizeTenantRule(parse(t.rule)), last30: { ...(n ? { orders: n.orders, dishes: n.dishes, base: n.base } : zero), amount: 0, would: n && same ? n.would : 0 }, open: o ? { orders: Number(o.orders), dishes: Number(o.dishes), base: Number(o.base), amount: Number(o.amount) } : zero };
    }),
  };
}
const audited = async (action: string, detail: string, ref: string, changes: import('./audit').Change[] = []) => (await import('./session.server')).audit(action, detail, null, undefined, { ref, changes });
const flat = (r: Rule, c: Currency = 'COP') => ({ Valor: ruleText(r, c), 'Pedidos del mesero': r.waiter, 'Pedidos sin confirmar en 48 h': r.late });
export async function setGeneral(next: Rule) {
  const was = await generalRule(), r = normalizeRule(next, DEFAULT_RULE);
  await database().execute("INSERT INTO platform_settings(`key`,value) VALUES ('commission',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(r)]);
  await audited('commission.rule', 'Regla general', '', (await import('./audit')).diff(flat(was), flat(r)));
}
/** Turns it on or off, or changes its rule. What was already ordered keeps the rule it had. */
export async function setTenant(slug: string, on: boolean, rule: Rule) {
  const t = await findTenant(slug); if (!t) throw new Error('No se encontró el restaurante');
  if (rule.kind === 'dish' && rule.rate > MAX_DISH) throw new Error('Revisa el valor por plato');
  await syncOne(t);
  await withTenant(t, async () => {
    const was = await ownRule(), next: TenantRule = { ...normalizeRule(rule), on, since: on ? (was.on && was.since ? was.since : new Date().toISOString()) : was.since }, { diff } = await import('./audit'), c = t.currency as Currency;
    await saveOwn(next);
    await audited(on ? (was.on ? 'commission.rule' : 'commission.on') : 'commission.off', on ? ruleText(next, c) : '', t.name, diff({ Comisión: was.on ? 'Encendida' : 'Apagada', ...flat(was, c) }, { Comisión: on ? 'Encendida' : 'Apagada', ...flat(next, c) }));
    (await import('./realtime.server')).publish({ type: 'orders' });
  });
}
/** Every restaurant at once. A value per dish is in pesos, so it only reaches restaurants in pesos. */
export async function setAll(on: boolean): Promise<number> {
  const rule = await generalRule(), { list } = await overview(); let n = 0;
  for (const t of list) if (t.rule.on !== on && (!on || rule.kind === 'percent' || t.currency === 'COP')) { await setTenant(t.slug, on, on ? rule : t.rule); n++; }
  return n;
}
export async function setCut(id: string, status: Cut['status']) {
  const db = database(), [c] = await rows<{ slug: string; name: string; period: string; status: string }>(db, '/*all-tenants*/ SELECT t.slug,t.name,c.period,c.status FROM commission_cuts c JOIN tenants t ON t.id=c.tenant_id WHERE c.id=?', [id]), t = c ? await findTenant(c.slug) : null;
  if (!c || !t) throw new Error('No se encontró el corte');
  const NAME: Record<string, string> = { pending: 'Por cobrar', paid: 'Pagado', waived: 'Perdonado' };
  await withTenant(t, async () => { await db.execute("UPDATE commission_cuts SET status=?,paid_at=IF(?='paid',UTC_TIMESTAMP(3),NULL) WHERE tenant_id={T} AND id=?", [status, status, id]); await audited('commission.cut', monthName(c.period), c.name, [{ field: 'Estado', from: NAME[c.status] ?? c.status, to: NAME[status]! }]); });
}
/** Order by order, to answer any question from the restaurant. */
export async function detail(slug: string, cutId: string) {
  const t = await findTenant(slug); if (!t) throw new Error('No se encontró el restaurante');
  return withTenant(t, async () => {
    const list = await rows<{ at: Date; code: string; kind: string; dishes: number; base: number; rule: 'percent' | 'dish'; rate: number; amount: number }>(database(), `SELECT at,code,kind,dishes,base,rule,rate,amount FROM commissions WHERE tenant_id={T} AND ${cutId ? 'cut_id=?' : 'cut_id IS NULL'} ORDER BY at LIMIT 50000`, cutId ? [cutId] : []);
    const k = 10 ** (t.currency === 'COP' ? 0 : 2);
    return { currency: t.currency, rows: list.map((x) => [new Date(x.at).toLocaleString('sv-SE', { timeZone: country(t.country).tz }), x.code, x.kind === 'charge' ? 'Pedido' : 'Devolución por cancelación', Number(x.dishes), Number(x.base) / k, ruleText({ kind: x.rule, rate: Number(x.rate) }, t.currency as Currency), Number(x.amount) / k]) };
  });
}
