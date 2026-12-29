/**
 * Caja, cocina y domicilios: server logic. Every action checks the signed-in role and the contracted modules.
 */
import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { database, rows } from './db.server';
import { readBrand } from './brand.server';
import { lockFor, readContentStrict, readService } from './site.server';
import { LOCKED_MSG, panelLocked } from './service';
import { phoneLabel } from './brand';
import { canDeliver, canEditMenu, canEditSite, canUseCaja, canUseKitchen, canVoid, canWait, type TeamRole } from './team-rules';
import {
  DEFAULT_MODULES, DEFAULT_POS, MODULE_INFO, INCOMING_DAYS, stageOf, type Stage, orderCode, parseCode, paymentError, summarizeSession, validTip,
  type KitchenState, type Modules, type PaymentInput, type PayMethod, type PosSettings,
} from './pos';
import type { Picked } from './menu';
import { fmt } from './money';
import { inScope, loadScope, needsBranch, scope } from './scope.server';
import { customerError, mainMethod, type EInvoiceCustomer, type EInvoiceInfo } from './einvoice';
import { attention, infoFor, queueInvoice, sessionCounts, sweep, voidInvoice } from './einvoice.server';

export type Actor = { id: string; email: string; role: TeamRole };
type Conn = Pool | PoolConnection;
type Val = string | number | boolean | null;

export class PosError extends Error {}
export const fail = (msg: string): never => { throw new PosError(msg); };

/** Signed-in account with a role allowed by `check`; the request must come from the site itself. */
export async function requireActor(check: (r: TeamRole) => boolean): Promise<Actor> {
  const { sessionActor, sameOrigin, noStore } = await import('./session.server');
  noStore();
  try { sameOrigin(); } catch { fail('Solicitud no permitida'); }
  const u = await sessionActor();
  if (!u) fail('Inicia sesión de nuevo');
  if (!u!.role) fail('No tienes permiso para esta acción');
  const actor = { id: u!.id, email: u!.display_name || u!.email, role: u!.role! } as Actor;
  if (await lockFor(actor.role)) fail(LOCKED_MSG);
  if (!check(actor.role)) fail('No tienes permiso para esta acción');
  await loadScope(actor.id, actor.role);
  return actor;
}

export async function q<T>(conn: Conn, sql: string, values: Val[] = []): Promise<T[]> {
  const [r] = await conn.execute<RowDataPacket[]>(sql, values);
  return r as T[];
}
export async function run(conn: Conn, sql: string, values: Val[] = []) {
  const [r] = await conn.execute<ResultSetHeader>(sql, values);
  return r;
}
export async function tx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
  const c = await database().getConnection();
  try {
    await c.beginTransaction();
    const out = await fn(c);
    await c.commit();
    return out;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally { c.release(); }
}
/** Next value of a named counter, atomic inside the current transaction. */
export async function nextCounter(conn: Conn, name: string): Promise<number> {
  await run(conn, 'INSERT INTO counters(tenant_id,name,value) VALUES ({T},?,LAST_INSERT_ID(1)) ON DUPLICATE KEY UPDATE value=LAST_INSERT_ID(value+1)', [name]);
  const [r] = await q<{ n: number }>(conn, 'SELECT LAST_INSERT_ID() AS n');
  return Number(r!.n);
}
/** Code of the next order, with the prefix chosen in Super Admin → Contenido. */
export const nextOrderCode = async (conn: Conn) => { const { prefix } = await readContentStrict(conn); return orderCode(await nextCounter(conn, 'order'), prefix); };

/* ---------------- settings ---------------- */
async function readJson<T extends object>(conn: Conn, key: string, defaults: T): Promise<T> {
  const [r] = await q<{ value: string | null }>(conn, 'SELECT value FROM site_settings WHERE tenant_id={T} AND `key`=?', [key]);
  if (!r?.value) return { ...defaults };
  try { return { ...defaults, ...(JSON.parse(r.value) as Partial<T>) }; } catch { return { ...defaults }; }
}
async function writeJson(conn: Conn, key: string, value: object) {
  await run(conn, 'INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)', [key, JSON.stringify(value)]);
}
export const getModules = (conn: Conn = database()) => readJson<Modules>(conn, 'modules', DEFAULT_MODULES);
export async function getPos(conn: Conn = database()): Promise<PosSettings> {
  const saved = await readJson<Partial<PosSettings>>(conn, 'pos', {});
  if (saved.headerLines && saved.footer != null) return { ...DEFAULT_POS, ...saved };
  // Until the restaurant edits its ticket texts, they come from the brand (address, phone and slogan).
  const b = await readBrand(conn);
  return { ...DEFAULT_POS, headerLines: [`${b.address}, ${b.city}`.slice(0, 48), `Tel. ${phoneLabel(b.whatsapp)}`], footer: `¡Gracias! ${b.slogan}`, ...saved };
}
export async function setModules(m: Modules) {
  const db = database();
  // «Próximamente» hides a module from the shop, but the Super Admin can still turn it on for one restaurant. The plan has to offer it.
  const { readPricing } = await import('./billing.server');
  const pricing = await readPricing(db);
  const [sub] = await q<{ plan: string }>(db, 'SELECT plan FROM subscriptions WHERE tenant_id={T}');
  const plan = sub?.plan ?? 'pro';
  const before = await getModules(db);
  for (const k of Object.keys(pricing.modules) as (keyof Modules)[]) {
    const mp = pricing.modules[k];
    // Only turning a module ON is checked: one already active keeps working until it is turned off.
    if (m[k] && !before[k] && (!mp.plans.includes(plan as (typeof mp.plans)[number]))) fail(`El módulo ${MODULE_INFO.find((i) => i.key === k)?.name ?? k} no está disponible en el plan actual`);
  }
  // Mesero and electronic invoicing need Caja (both are charged at the till).
  await writeJson(db, 'modules', { ...m, mesero: m.mesero && m.caja, facturacion: m.facturacion && m.caja, cocina: m.cocina && m.caja, domicilios: m.domicilios && m.caja });
  const { publish } = await import('./realtime.server'); publish({ type: 'menu' });
}
export async function setPos(p: PosSettings) { await writeJson(database(), 'pos', p); const { publish } = await import('./realtime.server'); publish({ type: 'menu' }); }
/** What the public cart needs: whether to offer the voluntary tip and with which choices. */
export async function publicPos() {
  try {
    const db = database();
    const [m, p, s] = await Promise.all([getModules(db), getPos(db), readService(db)]);
    return { tips: m.caja && !panelLocked(s), tipOptions: p.tipOptions, pay: await (await import('./diner-pay.server')).dinerOffer(m.pagos, db), payData: m.pagos };
  } catch { return { tips: false, tipOptions: DEFAULT_POS.tipOptions, pay: [], payData: false }; }
}

/* ---------------- orders ---------------- */
export type PosPayment = { id: string; method: PayMethod; amount: number; reference: string; cashReceived: number | null; byCourier: boolean; settled: boolean };
export type PosReceipt = { id: string; prefix: string; number: number; subtotal: number; tip: number; total: number; createdAt: string; cashier: string; voided: boolean; payments: PosPayment[];
  /** Electronic invoice of this receipt (Facturación module), or null. */
  einvoice: EInvoiceInfo | null };
export type PosItem = { id: string; name: string; qty: number; unit: number; total: number; options: Picked[]; note: string };
export type PosOrder = {
  id: string; code: string; createdAt: string; receivedAt: string | null; status: 'pending' | 'confirmed' | 'cancelled'; cancelReason: string;
  customerName: string; phone: string; delivery: 'mesa' | 'domicilio' | 'recoger'; table: string; address: string;
  payment: string; cashWith: string; notes: string; subtotal: number; tip: number; tipPercent: number | null; tipBy: 'none' | 'client' | 'cashier';
  kitchen: KitchenState; kitchenSentAt: string | null; kitchenStartedAt: string | null; kitchenDoneAt: string | null;
  courierId: string | null; courier: string; dispatchedAt: string | null; deliveredAt: string | null;
  receipt: PosReceipt | null; items: PosItem[];
  /** Mesero: table account this order belongs to, its round number and who sent it. */
  tabId: string | null; round: number | null; source: 'web' | 'mesero'; waiterId: string | null; waiter: string; servedAt: string | null; comandaPrinted: boolean;
  /** The rider confirmed the customer paid (method and amount), before marking it delivered. */
  collected: { at: string; method: PayMethod; amount: number } | null;
  /** Paid by the customer in the restaurant's own Wompi, already verified. */
  online: { at: string; ref: string } | null;
};

export const iso = (v: string | Date | null | undefined) => (v == null ? null : v instanceof Date ? v.toISOString() : new Date(v.includes('T') ? v : `${v.replace(' ', 'T')}Z`).toISOString());
const picked = (v: unknown): Picked[] => { try { const p = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(p) ? p.filter((x) => x && typeof x.group === 'string' && typeof x.name === 'string') : []; } catch { return []; } };
/** The account's name if it has one; otherwise the part of the email before @. */
export const shortName = (email: string | null | undefined) => (email ? email.split('@')[0]! : '');
/** SQL for an account's display name (alias of the accounts table): its name, or its email. */
export const nameSql = (a: string) => `COALESCE(NULLIF(${a}.display_name,''),${a}.email)`;

type OrderRow = Record<string, unknown> & { id: string; receipt_id: string | null };
const ORDER_FIELDS = `o.id,o.code,o.created_at,o.wa_received_at,o.status,o.cancel_reason,o.customer_name,o.customer_phone,o.delivery,o.table_number,o.address,o.payment,o.cash_with,o.notes,o.total,o.tip,o.tip_percent,o.tip_by,
  o.kitchen,o.kitchen_sent_at,o.kitchen_started_at,o.kitchen_done_at,o.courier_id,${nameSql('c')} AS courier_email,o.dispatched_at,o.delivered_at,o.receipt_id,
  o.tab_id,o.round_no,o.source,o.waiter_id,${nameSql('w')} AS waiter_email,o.served_at,o.comanda_printed_at,
  o.courier_collected_at,o.courier_collected_method,o.courier_collected_amount,o.online_paid_at,o.online_ref`;

export async function loadOrders(conn: Conn, where: string, values: Val[] = [], limit = 300): Promise<PosOrder[]> {
  const b = inScope('o.branch_id');
  const orderRows = await q<OrderRow>(conn, `SELECT ${ORDER_FIELDS} FROM orders o LEFT JOIN accounts c ON c.id=o.courier_id LEFT JOIN accounts w ON w.id=o.waiter_id WHERE o.tenant_id={T} AND o.is_demo=0 AND (${where})${b.sql} ORDER BY o.created_at DESC LIMIT ${Math.min(500, Math.max(1, limit))}`, [...values, ...b.values]);
  if (!orderRows.length) return [];
  const ids = orderRows.map((o) => o.id);
  const marks = ids.map(() => '?').join(',');
  const items = await q<Record<string, unknown>>(conn, `SELECT id,order_id,name,quantity,unit_base_price,unit_addons_total,line_total,addons,note FROM order_items WHERE order_id IN (${marks})`, ids);
  const receiptIds = orderRows.map((o) => o.receipt_id).filter((x): x is string => !!x);
  const receipts = receiptIds.length ? await q<Record<string, unknown>>(conn, `SELECT r.*,${nameSql('a')} AS cashier_email FROM receipts r LEFT JOIN accounts a ON a.id=r.cashier_id WHERE r.tenant_id={T} AND r.id IN (${receiptIds.map(() => '?').join(',')})`, receiptIds) : [];
  const pays = receiptIds.length ? await q<Record<string, unknown>>(conn, `SELECT * FROM receipt_payments WHERE receipt_id IN (${receiptIds.map(() => '?').join(',')})`, receiptIds) : [];
  const einv = await infoFor(conn, receiptIds);
  const byReceipt = new Map<string, PosPayment[]>();
  for (const p of pays) {
    const id = String(p['receipt_id']);
    byReceipt.set(id, [...(byReceipt.get(id) ?? []), {
      id: String(p['id']), method: p['method'] as PayMethod, amount: Number(p['amount']), reference: String(p['reference'] ?? ''),
      cashReceived: p['cash_received'] == null ? null : Number(p['cash_received']), byCourier: !!p['by_courier'], settled: !!p['settlement_id'],
    }]);
  }
  const receiptMap = new Map(receipts.map((r) => [String(r['id']), {
    id: String(r['id']), prefix: String(r['prefix']), number: Number(r['number']), subtotal: Number(r['subtotal']), tip: Number(r['tip']), total: Number(r['total']),
    createdAt: iso(r['created_at'] as string)!, cashier: shortName(r['cashier_email'] as string), voided: !!r['voided_at'], payments: byReceipt.get(String(r['id'])) ?? [],
    einvoice: einv.get(String(r['id'])) ?? null,
  } satisfies PosReceipt]));
  const itemsBy = new Map<string, PosItem[]>();
  for (const i of items) {
    const id = String(i['order_id']);
    itemsBy.set(id, [...(itemsBy.get(id) ?? []), {
      id: String(i['id']), name: String(i['name']), qty: Number(i['quantity']), unit: Number(i['unit_base_price']) + Number(i['unit_addons_total']), total: Number(i['line_total']),
      options: picked(i['addons']), note: String(i['note'] ?? ''),
    }]);
  }
  return orderRows.map((o) => ({
    id: o.id, code: String(o['code'] ?? ''), createdAt: iso(o['created_at'] as string)!, receivedAt: iso(o['wa_received_at'] as string),
    status: o['status'] as PosOrder['status'], cancelReason: String(o['cancel_reason'] ?? ''),
    customerName: String(o['customer_name']), phone: String(o['customer_phone']), delivery: o['delivery'] as PosOrder['delivery'],
    table: String(o['table_number'] ?? ''), address: String(o['address'] ?? ''), payment: String(o['payment']), cashWith: String(o['cash_with'] ?? ''), notes: String(o['notes'] ?? ''),
    subtotal: Number(o['total']), tip: Number(o['tip'] ?? 0), tipPercent: o['tip_percent'] == null ? null : Number(o['tip_percent']), tipBy: (o['tip_by'] ?? 'none') as PosOrder['tipBy'],
    kitchen: (o['kitchen'] ?? 'none') as KitchenState, kitchenSentAt: iso(o['kitchen_sent_at'] as string), kitchenStartedAt: iso(o['kitchen_started_at'] as string), kitchenDoneAt: iso(o['kitchen_done_at'] as string),
    courierId: (o['courier_id'] as string | null) ?? null, courier: shortName(o['courier_email'] as string), dispatchedAt: iso(o['dispatched_at'] as string), deliveredAt: iso(o['delivered_at'] as string),
    receipt: o.receipt_id ? receiptMap.get(o.receipt_id) ?? null : null,
    items: itemsBy.get(o.id) ?? [],
    tabId: (o['tab_id'] as string | null) ?? null, round: o['round_no'] == null ? null : Number(o['round_no']), source: (o['source'] ?? 'web') as PosOrder['source'],
    waiterId: (o['waiter_id'] as string | null) ?? null, waiter: shortName(o['waiter_email'] as string), servedAt: iso(o['served_at'] as string), comandaPrinted: !!o['comanda_printed_at'],
    collected: o['courier_collected_at'] ? { at: iso(o['courier_collected_at'] as string)!, method: (o['courier_collected_method'] ?? 'efectivo') as PayMethod, amount: Number(o['courier_collected_amount'] ?? 0) } : null,
    online: o['online_paid_at'] ? { at: iso(o['online_paid_at'] as string)!, ref: String(o['online_ref'] ?? '') } : null,
  }));
}
export async function oneOrder(conn: Conn, id: string, lock = false): Promise<PosOrder> {
  if (lock) await q(conn, 'SELECT id FROM orders WHERE tenant_id={T} AND id=? FOR UPDATE', [id]);
  const [o] = await loadOrders(conn, 'o.id=?', [id], 1);
  if (!o) fail('No se encontró el pedido');
  return o!;
}
export const activeReceipt = (o: PosOrder) => (o.receipt && !o.receipt.voided ? o.receipt : null);

/* ---------------- cash session ---------------- */
export async function openSession(conn: Conn = database()) {
  // Every branch opens and closes its own till.
  const { many, id } = scope(), mine: Val[] = many ? [id] : [];
  const [s] = await q<Record<string, unknown>>(conn, `SELECT s.*,${nameSql('a')} AS opened_email FROM cash_sessions s LEFT JOIN accounts a ON a.id=s.opened_by WHERE s.tenant_id={T} AND s.closed_at IS NULL${many ? ' AND s.branch_id <=> ?' : ''} ORDER BY s.opened_at DESC LIMIT 1`, mine);
  return s ? { id: String(s['id']), openedAt: iso(s['opened_at'] as string)!, openedBy: shortName(s['opened_email'] as string), openingCash: Number(s['opening_cash']) } : null;
}
async function sessionSummary(conn: Conn, sessionId: string, opening: number) {
  const receipts = await q<Record<string, unknown>>(conn, `SELECT r.id,r.prefix,r.number,r.total,r.tip,r.voided_at,o.code,o.tip_by,o.customer_name,t.table_number
    FROM receipts r LEFT JOIN orders o ON o.id=r.order_id LEFT JOIN table_tabs t ON t.id=r.tab_id WHERE r.tenant_id={T} AND r.session_id=? ORDER BY r.created_at`, [sessionId]);
  const ids = receipts.map((r) => String(r['id']));
  const pays = ids.length ? await q<Record<string, unknown>>(conn, `SELECT receipt_id,method,amount,by_courier,settlement_id FROM receipt_payments WHERE receipt_id IN (${ids.map(() => '?').join(',')})`, ids) : [];
  const [st] = await q<{ s: number | null }>(conn, 'SELECT SUM(amount) AS s FROM courier_settlements WHERE tenant_id={T} AND session_id=?', [sessionId]);
  const summary = summarizeSession(opening, receipts.map((r) => ({
    total: Number(r['total']), tip: Number(r['tip']), voided: !!r['voided_at'],
    receipt: `${r['prefix'] ? `${String(r['prefix'])}-` : ''}${String(r['number']).padStart(6, '0')}`,
    label: r['table_number'] != null ? `Mesa ${String(r['table_number'])}` : `#${String(r['code'] ?? '')} ${String(r['customer_name'] ?? '')}`.trim(),
    tipBy: r['tip_by'] === 'client' ? 'client' as const : 'cashier' as const,
    payments: pays.filter((p) => p['receipt_id'] === r['id']).map((p) => ({ method: p['method'] as PayMethod, amount: Number(p['amount']), byCourier: !!p['by_courier'], settled: !!p['settlement_id'] })),
  })), Number(st?.s ?? 0));
  return { ...summary, einvoices: await sessionCounts(conn, sessionId) };
}

/* ---------------- couriers ---------------- */
async function couriers(conn: Conn) {
  const b = inScope('r.branch_id'), ob = inScope('o.branch_id');
  const list = await q<{ id: string; email: string }>(conn, `SELECT a.id,${nameSql('a')} AS email FROM accounts a JOIN user_roles r ON r.user_id=a.id WHERE r.tenant_id={T} AND r.role='domiciliario'${b.sql} ORDER BY 2`, b.values);
  const pending = await q<{ courier_id: string; s: number }>(conn, `SELECT p.courier_id,SUM(p.amount) AS s FROM receipt_payments p JOIN receipts r ON r.id=p.receipt_id
    JOIN orders o ON o.receipt_id=r.id WHERE r.tenant_id={T} AND p.by_courier=1 AND p.method='efectivo' AND p.settlement_id IS NULL AND r.voided_at IS NULL AND o.delivered_at IS NOT NULL AND p.courier_id IS NOT NULL${ob.sql} GROUP BY p.courier_id`, ob.values);
  const map = new Map(pending.map((p) => [p.courier_id, Number(p.s)]));
  return list.map((c) => ({ id: c.id, name: shortName(c.email), pendingCash: map.get(c.id) ?? 0 }));
}

/* ---------------- actions ---------------- */
export async function settingsFor(actor: Actor) {
  const db = database();
  const [modules, pos, content] = await Promise.all([getModules(db), getPos(db), readContentStrict(db)]);
  return { role: actor.role, modules, pos, orderPrefix: content.prefix, scope: scope() };
}

/** Orders from the menu that nobody has accepted or cancelled. An order is never hidden: it leaves this list only when someone answers it. */
const NEW_ORDERS = `o.source='web' AND o.status='pending' AND o.wa_received_at IS NULL AND o.created_at >= UTC_TIMESTAMP() - INTERVAL ${INCOMING_DAYS} DAY`;
export async function incoming() {
  const db = database(), [modules, pos] = await Promise.all([getModules(db), getPos(db)]);
  const orders = await loadOrders(db, NEW_ORDERS);
  return { orders, caja: modules.caja, /** «Aceptar» can send it straight to the kitchen screen. */ screen: modules.caja && modules.cocina && pos.kitchenScreen, paper: pos.printWithScreen };
}

/** The till's view: orders of the last 36 hours that still matter, the open session and the riders. */
export async function queue() {
  const db = database();
  const [modules, pos, session] = await Promise.all([getModules(db), getPos(db), openSession(db)]);
  if (!modules.caja) fail('El módulo de Caja no está activo');
  const orders = await loadOrders(db, `o.code IS NOT NULL AND o.created_at >= UTC_TIMESTAMP() - INTERVAL 36 HOUR`);
  const summary = session ? await sessionSummary(db, session.id, session.openingCash) : null;
  const tabs = modules.mesero ? await (await import('./mesas.server')).activeTabs(db, pos) : [];
  if (modules.facturacion) sweep();
  return { now: new Date().toISOString(), orders, session, summary, couriers: modules.domicilios ? await couriers(db) : [], modules, pos, tabs, alerts: await openAlerts(db),
    einvoices: modules.facturacion ? await attention() : [] };
}

export async function receive(code: string) {
  const n = parseCode(code);
  if (!n) fail('Escribe el código del pedido, por ejemplo 142');
  return tx(async (c) => {
    // The running number never repeats, so the order is the same whatever prefix was in use that day.
    const { prefix, oldPrefixes } = await readContentStrict(c);
    const codes = [prefix, ...oldPrefixes, 'MY'].filter((x, i, all) => all.indexOf(x) === i).map((x) => orderCode(n!, x));
    const [row] = await q<{ id: string; status: string; wa_received_at: unknown; branch_id: string | null }>(c, `SELECT id,status,wa_received_at,branch_id FROM orders WHERE tenant_id={T} AND code IN (${codes.map(() => '?').join(',')}) AND is_demo=0 FOR UPDATE`, codes);
    if (!row) fail(`No hay un pedido con el código ${codes[0]}`);
    if (scope().id && row!.branch_id && row!.branch_id !== scope().id) fail(`Ese pedido es de la sede ${scope().list.find((b) => b.id === row!.branch_id)?.name ?? 'que ya no está activa'}`);
    if (row!.status === 'cancelled') fail('Ese pedido fue cancelado');
    if (!row!.wa_received_at) await run(c, "UPDATE orders SET wa_received_at=UTC_TIMESTAMP(3), status='confirmed', confirmed_at=COALESCE(confirmed_at,UTC_TIMESTAMP(3)), updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?", [row!.id]);
    return oneOrder(c, row!.id);
  });
}

export async function sendKitchen(id: string) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (o.status === 'pending' && !o.receivedAt) fail('Primero acepta el pedido');
    if (o.kitchen === 'none') await run(c, "UPDATE orders SET kitchen='pending', kitchen_sent_at=UTC_TIMESTAMP(3), updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?", [id]);
    return oneOrder(c, id);
  });
}

export async function kitchenBoard() {
  const db = database();
  const modules = await getModules(db);
  const orders = await loadOrders(db, `o.status<>'cancelled' AND o.kitchen<>'none' AND o.kitchen_sent_at >= UTC_TIMESTAMP() - INTERVAL 24 HOUR
    AND ((o.delivered_at IS NULL AND o.served_at IS NULL) OR COALESCE(o.served_at,o.delivered_at) >= UTC_TIMESTAMP() - INTERVAL 60 MINUTE)`);
  return { now: new Date().toISOString(), screen: modules.cocina, orders: orders.reverse() };
}

/** Moves an order on the kitchen screen. Going back clears the dates of the steps that are undone. */
export async function setKitchen(actor: Actor, id: string, to: Stage) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true), was = stageOf(o);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (o.kitchen === 'none') fail('La comanda aún no se ha enviado a cocina');
    if (was === to) return o;
    if (to === 'way' && o.delivery !== 'domicilio') fail('Solo los domicilios salen a la calle');
    // The rider collects and delivers: the kitchen can't close or reopen their delivery.
    if (o.courierId && (to === 'delivered' || was === 'delivered') && !canUseCaja(actor.role)) fail('Este domicilio lo marca como entregado el domiciliario');
    if (was === 'delivered' && activeReceipt(o)?.payments.some((p) => p.settled)) fail('Ese domicilio ya se liquidó en caja');
    const now = 'UTC_TIMESTAMP(3)', clear = { kitchen_started_at: 'NULL', kitchen_done_at: 'NULL', dispatched_at: 'NULL', delivered_at: 'NULL', served_at: 'NULL' };
    const keep = (k: keyof typeof clear) => `COALESCE(${k},${now})`;
    const set: Record<string, string> = to === 'pending' ? { ...clear, kitchen: "'pending'" }
      : to === 'preparing' ? { ...clear, kitchen: "'preparing'", kitchen_started_at: keep('kitchen_started_at') }
      : to === 'done' ? { kitchen: "'done'", kitchen_done_at: keep('kitchen_done_at'), dispatched_at: 'NULL', delivered_at: 'NULL', served_at: 'NULL' }
      : to === 'way' ? { kitchen: "'done'", kitchen_done_at: keep('kitchen_done_at'), dispatched_at: keep('dispatched_at'), delivered_at: 'NULL', served_at: 'NULL' }
      // A round of a table is «served»; the account closes at the till.
      : { kitchen: "'done'", kitchen_done_at: keep('kitchen_done_at'), [o.tabId ? 'served_at' : 'delivered_at']: now };
    await run(c, `UPDATE orders SET ${Object.entries(set).map(([k, v]) => `${k}=${v}`).join(', ')}, updated_at=${now} WHERE tenant_id={T} AND id=?`, [id]);
    return oneOrder(c, id);
  });
}

export async function charge(actor: Actor, id: string, tipIn: number | null, payments: PaymentInput[], customer: EInvoiceCustomer | null = null) {
  return tx(async (c) => {
    const modules = await getModules(c);
    const pos = await getPos(c);
    const session = await openSession(c);
    if (!session) fail('Abre la caja antes de cobrar');
    const o = await oneOrder(c, id, true);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (o.status === 'pending' && !o.receivedAt) fail('Primero acepta el pedido');
    if (activeReceipt(o)) fail('Este pedido ya tiene comprobante');
    if (o.tabId) fail(`Este pedido es parte de la cuenta de la Mesa ${o.table}: cóbralo desde la mesa`);
    const tip = o.tipBy === 'client' ? o.tip : Math.max(0, Math.round(tipIn ?? 0));
    if (!validTip(o.subtotal, tip)) fail('La propina no es válida');
    const total = o.subtotal + tip;
    const error = paymentError(total, payments);
    if (error) fail(error);
    if (payments.some((p) => p.byCourier) && !(modules.domicilios && o.delivery === 'domicilio')) fail('Solo los domicilios los cobra el domiciliario');
    const customerErr = modules.facturacion ? customerError(customer) : null;
    if (customerErr) fail(customerErr);
    const number = await nextCounter(c, 'receipt');
    const receiptId = randomUUID();
    await run(c, `INSERT INTO receipts(tenant_id,branch_id,id,prefix,number,order_id,session_id,subtotal,tip,total,cashier_id,created_at) VALUES ({T},?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3))`,
      [scope().id, receiptId, pos.prefix.slice(0, 10), number, id, session!.id, o.subtotal, tip, total, actor.id]);
    for (const p of payments) {
      await run(c, 'INSERT INTO receipt_payments(id,receipt_id,method,amount,reference,cash_received,by_courier,courier_id) VALUES (?,?,?,?,?,?,?,?)', [
        randomUUID(), receiptId, p.method, p.amount, (p.reference ?? '').slice(0, 40), p.method === 'efectivo' ? p.cashReceived ?? null : null,
        p.byCourier ? 1 : 0, p.byCourier ? o.courierId : null,
      ]);
    }
    await run(c, `UPDATE orders SET receipt_id=?, tip=?, tip_by=?, tip_percent=IF(?='client',tip_percent,NULL), updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?`,
      [receiptId, tip, o.tipBy === 'client' ? 'client' : tip > 0 ? 'cashier' : 'none', o.tipBy, id]);
    if (modules.facturacion) {
      const lines = o.items.map((i) => ({ code: i.id.slice(0, 8), name: [i.name, ...i.options.map((o) => o.name)].join(' · '), qty: i.qty, unit: i.total / i.qty }));
      await queueInvoice(c, receiptId, invoiceRef(pos.prefix, number, receiptId), lines, customer, mainMethod(payments),
        `Pedido #${o.code}${tip > 0 ? ` · Propina voluntaria ${fmt(tip)} (no hace parte de la factura)` : ''}`);
    }
    return oneOrder(c, id);
  });
}

/** Provider reference of a receipt's invoice: its number plus a piece of its id (unique even if counters restart). */
export const invoiceRef = (prefix: string, number: number, receiptId: string) => `${prefix ? `${prefix.slice(0, 10)}-` : ''}${String(number).padStart(6, '0')}-${receiptId.slice(0, 6)}`;

export async function voidReceipt(actor: Actor, id: string, reason: string) {
  if (reason.trim().length < 3) fail('Escribe el motivo de la anulación');
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    const r = activeReceipt(o);
    if (!r) fail('Este pedido no tiene un comprobante vigente');
    if (r!.payments.some((p) => p.settled)) fail('Ese efectivo ya se liquidó al domiciliario; no se puede anular');
    await run(c, 'UPDATE receipts SET voided_at=UTC_TIMESTAMP(3), voided_by=?, void_reason=? WHERE tenant_id={T} AND id=?', [actor.id, reason.trim().slice(0, 160), r!.id]);
    await voidInvoice(c, r!.id, reason.trim());
    await run(c, 'UPDATE orders SET receipt_id=NULL, updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?', [id]);
    return { order: await oneOrder(c, id), voided: r! };
  });
}

/** What already has a valid receipt cannot stop being a sale: that receipt goes first. */
async function uncharged(c: Conn, o: PosOrder) {
  if (activeReceipt(o)) fail('El pedido ya está cobrado: primero anula su comprobante en Caja (Administrador)');
  if (!o.tabId) return;
  const [paid] = await q<{ n: number }>(c, 'SELECT COUNT(*) AS n FROM receipts WHERE tenant_id={T} AND tab_id=? AND voided_at IS NULL', [o.tabId]);
  if (Number(paid?.n ?? 0) > 0) fail('La cuenta de esta mesa ya tiene pagos: primero anula esos cobros en Caja (Administrador)');
}

export async function cancelOrder(id: string, reason: string) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    await uncharged(c, o);
    await run(c, "UPDATE orders SET status='cancelled', cancel_reason=?, updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?", [reason.trim().slice(0, 160) || 'Cancelado en caja', id]);
    return oneOrder(c, id);
  });
}

/** Status changed from Inicio. The same rules as Caja: what is already charged needs its receipt voided first. */
export async function setStatus(id: string, status: 'pending' | 'confirmed' | 'cancelled') {
  // Sample orders never reach the till.
  const demo = await run(database(), 'UPDATE orders SET status=?,updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=? AND is_demo=1', [status, id]);
  if (demo.affectedRows) return null;
  if (status === 'cancelled') return cancelOrder(id, 'Cancelado desde Inicio');
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (status === 'pending') await uncharged(c, o);
    await run(c, `UPDATE orders SET status=?,confirmed_at=IF(?='confirmed',UTC_TIMESTAMP(3),NULL),wa_received_at=IF(status='confirmed',COALESCE(wa_received_at,UTC_TIMESTAMP(3)),IF(status='pending' AND kitchen='none' AND receipt_id IS NULL,NULL,wa_received_at)),updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?`, [status, status, id]);
    return oneOrder(c, id);
  });
}

export async function assignCourier(id: string, courierId: string) {
  return tx(async (c) => {
    const modules = await getModules(c);
    if (!modules.domicilios) fail('El módulo de Domicilios no está activo');
    const rb = inScope('r.branch_id');
    const [courier] = await q<{ id: string }>(c, "SELECT a.id FROM accounts a JOIN user_roles r ON r.user_id=a.id WHERE r.tenant_id={T} AND a.id=? AND r.role='domiciliario'" + rb.sql, [courierId, ...rb.values]);
    if (!courier) fail('Elige un domiciliario');
    const o = await oneOrder(c, id, true);
    if (o.delivery !== 'domicilio') fail('Solo los domicilios se asignan a un domiciliario');
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (o.deliveredAt) fail('El pedido ya fue entregado');
    const r = activeReceipt(o);
    if (r?.payments.some((p) => p.settled)) fail('Ese efectivo ya se liquidó');
    await run(c, "UPDATE orders SET courier_id=?, dispatched_at=IF(kitchen IN ('pending','preparing'),NULL,COALESCE(dispatched_at,UTC_TIMESTAMP(3))), updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?", [courierId, id]);
    if (r) await run(c, 'UPDATE receipt_payments SET courier_id=? WHERE receipt_id=? AND by_courier=1', [courierId, r.id]);
    return oneOrder(c, id);
  });
}

/** The rider picked it up and leaves: the customer sees «En camino». */
export async function leave(actor: Actor, id: string) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (o.courierId !== actor.id) fail('Este domicilio no está asignado a ti');
    if (o.kitchen === 'pending' || o.kitchen === 'preparing') fail('La cocina todavía lo está preparando');
    await run(c, 'UPDATE orders SET dispatched_at=COALESCE(dispatched_at,UTC_TIMESTAMP(3)), updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?', [id]);
    return oneOrder(c, id);
  });
}

export async function markDelivered(actor: Actor, id: string, payments: PaymentInput[] | null) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (canDeliver(actor.role)) {
      if (o.courierId !== actor.id) fail('Este domicilio no está asignado a ti');
    } else if (!canUseCaja(actor.role)) fail('No tienes permiso para esta acción');
    const r = activeReceipt(o);
    // The rider can record that the customer paid differently (same total).
    if (payments && r) await replacePayments(c, o, r, payments);
    if (canDeliver(actor.role) && toCollect(o) > 0 && !o.collected) fail('Primero confirma el cobro con «Cobrar»');
    await run(c, "UPDATE orders SET delivered_at=COALESCE(delivered_at,UTC_TIMESTAMP(3)), kitchen=IF(kitchen='none','none','done'), kitchen_done_at=IF(kitchen='none',NULL,COALESCE(kitchen_done_at,UTC_TIMESTAMP(3))), updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?", [id]);
    return oneOrder(c, id);
  });
}

/** What the rider must collect: the cash the till left to them, or the whole order when it has no receipt yet. */
export const toCollect = (o: PosOrder) => {
  const r = activeReceipt(o);
  return r ? r.payments.filter((p) => p.byCourier).reduce((s, p) => s + p.amount, 0) : o.online ? 0 : o.subtotal + o.tip;
};

async function replacePayments(c: Conn, o: PosOrder, r: PosReceipt, payments: PaymentInput[]) {
  if (r.payments.some((p) => p.settled)) fail('Ese efectivo ya se liquidó');
  const err = paymentError(r.total, payments);
  if (err) fail(err);
  await run(c, 'DELETE FROM receipt_payments WHERE receipt_id=?', [r.id]);
  for (const p of payments) {
    const byCourier = p.method === 'efectivo';
    await run(c, 'INSERT INTO receipt_payments(id,receipt_id,method,amount,reference,cash_received,by_courier,courier_id) VALUES (?,?,?,?,?,?,?,?)', [
      randomUUID(), r.id, p.method, p.amount, (p.reference ?? '').slice(0, 40), null, byCourier ? 1 : 0, byCourier ? o.courierId : null,
    ]);
  }
}

/**
 * The rider confirms they collected the payment ("Cobrar"). With a receipt it may also record a different way of paying;
 * without one it keeps the method and amount so the till bills it that way.
 */
export async function collect(actor: Actor, id: string, method: PayMethod | null, payments: PaymentInput[] | null) {
  return tx(async (c) => {
    const o = await oneOrder(c, id, true);
    if (o.status === 'cancelled') fail('El pedido está cancelado');
    if (o.courierId !== actor.id) fail('Este domicilio no está asignado a ti');
    if (o.deliveredAt) fail('El pedido ya fue entregado');
    const r = activeReceipt(o);
    if (r && payments) await replacePayments(c, o, r, payments);
    const after = r ? await oneOrder(c, id) : o;
    const amount = toCollect(after);
    const ar = activeReceipt(after);
    const main = ar ? ([...ar.payments].sort((a, b) => b.amount - a.amount)[0]?.method ?? 'efectivo') : method ?? 'efectivo';
    await run(c, 'UPDATE orders SET courier_collected_at=UTC_TIMESTAMP(3), courier_collected_method=?, courier_collected_amount=?, updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?', [main, amount, id]);
    return oneOrder(c, id);
  });
}

export async function courierMine(actor: Actor) {
  const db = database();
  const orders = await loadOrders(db, `o.courier_id=? AND o.status<>'cancelled' AND (o.delivered_at IS NULL OR o.delivered_at >= UTC_TIMESTAMP() - INTERVAL 18 HOUR)`, [actor.id]);
  const [p] = await q<{ s: number | null }>(db, `SELECT SUM(p.amount) AS s FROM receipt_payments p JOIN receipts r ON r.id=p.receipt_id JOIN orders o ON o.receipt_id=r.id
    WHERE r.tenant_id={T} AND p.courier_id=? AND p.by_courier=1 AND p.method='efectivo' AND p.settlement_id IS NULL AND r.voided_at IS NULL AND o.delivered_at IS NOT NULL`, [actor.id]);
  return { now: new Date().toISOString(), orders, pendingCash: Number(p?.s ?? 0) };
}

/** One delivery in a rider's settlement: how it was paid and the cash the rider must hand in. */
export type SettleRow = { id: string; code: string; customer: string; deliveredAt: string | null; total: number; cash: number;
  payments: { method: PayMethod; amount: number; byCourier: boolean }[]; unbilled: boolean; collected: PosOrder['collected'] };

/**
 * Deliveries a settlement covers: the ones with cash still to hand in, plus every delivery since the rider's last settlement
 * (paid by card or transfer, shown for the record). Orders the rider charged that the till has not billed yet are flagged.
 */
async function settleRows(c: Conn, courierId: string, lock = false): Promise<SettleRow[]> {
  const b = inScope('k.branch_id');
  const [last] = await q<{ at: string | Date | null }>(c, `SELECT MAX(s.created_at) AS at FROM courier_settlements s LEFT JOIN cash_sessions k ON k.id=s.session_id WHERE s.tenant_id={T} AND s.courier_id=?${b.sql}`, [courierId, ...b.values]);
  const since = last?.at ? iso(last.at)!.slice(0, 23).replace('T', ' ') : '2000-01-01 00:00:00';
  const orders = await loadOrders(c, `o.courier_id=? AND o.status<>'cancelled' AND o.delivered_at IS NOT NULL AND (o.delivered_at > ? OR EXISTS (
    SELECT 1 FROM receipt_payments p JOIN receipts r ON r.id=p.receipt_id WHERE r.id=o.receipt_id AND r.voided_at IS NULL AND p.by_courier=1 AND p.method='efectivo' AND p.settlement_id IS NULL))`, [courierId, since], 200);
  if (lock && orders.length) await q(c, `SELECT id FROM orders WHERE tenant_id={T} AND id IN (${orders.map(() => '?').join(',')}) FOR UPDATE`, orders.map((o) => o.id));
  return orders.map((o) => {
    const r = activeReceipt(o);
    const payments = r ? r.payments.map((p) => ({ method: p.method, amount: p.amount, byCourier: p.byCourier })) : [];
    const cash = r ? r.payments.filter((p) => p.byCourier && p.method === 'efectivo' && !p.settled).reduce((s, p) => s + p.amount, 0) : 0;
    return { id: o.id, code: o.code, customer: o.customerName, deliveredAt: o.deliveredAt, total: r ? r.total : o.subtotal + o.tip, cash, payments, unbilled: !r, collected: o.collected };
  }).sort((a, b) => String(a.deliveredAt).localeCompare(String(b.deliveredAt)));
}

export async function settlePreview(courierId: string) {
  const db = database();
  const [name] = await q<{ email: string }>(db, `SELECT ${nameSql('a')} AS email FROM accounts a WHERE a.id=?`, [courierId]);
  const rows = await settleRows(db, courierId);
  return { courier: shortName(name?.email), rows, cash: rows.reduce((s, r) => s + r.cash, 0) };
}

export async function settle(actor: Actor, courierId: string) {
  return tx(async (c) => {
    const session = await openSession(c);
    if (!session) fail('Abre la caja antes de liquidar');
    const rows = await settleRows(c, courierId, true);
    if (!rows.length) fail('Ese domiciliario no tiene entregas por liquidar');
    const unbilled = rows.filter((r) => r.unbilled);
    if (unbilled.length) fail(`Primero factura ${unbilled.map((r) => `#${r.code}`).join(', ')}: el domiciliario ya lo cobró`);
    const ob = inScope('o.branch_id');
    const pays = await q<{ id: string; amount: number }>(c, `SELECT p.id,p.amount FROM receipt_payments p JOIN receipts r ON r.id=p.receipt_id JOIN orders o ON o.receipt_id=r.id
      WHERE r.tenant_id={T} AND p.courier_id=? AND p.by_courier=1 AND p.method='efectivo' AND p.settlement_id IS NULL AND r.voided_at IS NULL AND o.delivered_at IS NOT NULL${ob.sql} FOR UPDATE`, [courierId, ...ob.values]);
    const amount = pays.reduce((s, p) => s + Number(p.amount), 0);
    const sid = randomUUID();
    await run(c, 'INSERT INTO courier_settlements(tenant_id,id,courier_id,session_id,amount,created_by,created_at) VALUES ({T},?,?,?,?,?,UTC_TIMESTAMP(3))', [sid, courierId, session!.id, amount, actor.id]);
    for (const p of pays) await run(c, 'UPDATE receipt_payments SET settlement_id=? WHERE id=?', [sid, p.id]);
    const [name] = await q<{ email: string }>(c, `SELECT ${nameSql('a')} AS email FROM accounts a WHERE a.id=?`, [courierId]);
    return { amount, deliveries: rows.length, courier: shortName(name?.email), at: new Date().toISOString() };
  });
}

/** Cash-close log: the rider cash of this session's receipts not handed in yet, delivery by delivery. */
export async function pendingCourierLog() {
  const db = database();
  const s = await openSession(db);
  if (!s) return { rows: [] };
  const rows = await q<Record<string, unknown>>(db, `SELECT o.code,o.customer_name,o.delivered_at,r.prefix,r.number,r.created_at,p.amount,${nameSql('a')} AS courier
    FROM receipt_payments p JOIN receipts r ON r.id=p.receipt_id JOIN orders o ON o.receipt_id=r.id LEFT JOIN accounts a ON a.id=p.courier_id
    WHERE r.tenant_id={T} AND r.session_id=? AND r.voided_at IS NULL AND p.by_courier=1 AND p.method='efectivo' AND p.settlement_id IS NULL ORDER BY r.created_at`, [s.id]);
  return { rows: rows.map((r) => ({
    code: String(r['code'] ?? ''), customer: String(r['customer_name'] ?? ''), courier: r['courier'] ? shortName(String(r['courier'])) : '',
    receipt: `${r['prefix'] ? `${String(r['prefix'])}-` : ''}${String(r['number']).padStart(6, '0')}`, billedAt: iso(r['created_at'] as string)!,
    deliveredAt: iso(r['delivered_at'] as string), amount: Number(r['amount']),
  })) };
}

export async function startSession(actor: Actor, openingCash: number) {
  if (!Number.isInteger(openingCash) || openingCash < 0 || openingCash > 50_000_000) fail('Escribe la base de caja');
  return tx(async (c) => {
    await q(c, 'SELECT id FROM tenants WHERE id={T} FOR UPDATE');
    if (needsBranch()) fail('Elige arriba la sede de esta caja');
    if (await openSession(c)) fail('Ya hay una caja abierta');
    await run(c, 'INSERT INTO cash_sessions(tenant_id,branch_id,id,opened_by,opened_at,opening_cash) VALUES ({T},?,?,?,UTC_TIMESTAMP(3),?)', [scope().id, randomUUID(), actor.id, openingCash]);
    return openSession(c);
  });
}

export async function closeSession(actor: Actor, counted: number, notes: string) {
  if (!Number.isInteger(counted) || counted < 0) fail('Escribe el efectivo contado');
  return tx(async (c) => {
    const s = await openSession(c);
    if (!s) fail('No hay una caja abierta');
    const summary = await sessionSummary(c, s!.id, s!.openingCash);
    await run(c, 'UPDATE cash_sessions SET closed_at=UTC_TIMESTAMP(3), closed_by=?, expected_cash=?, counted_cash=?, notes=? WHERE tenant_id={T} AND id=?', [actor.id, summary.expectedCash, counted, notes.trim().slice(0, 200), s!.id]);
    return { session: { ...s!, closedAt: new Date().toISOString(), closedBy: shortName(actor.email) }, summary, counted, difference: counted - summary.expectedCash, notes: notes.trim().slice(0, 200) };
  });
}

/* ---------------- kitchen alerts ("Ingrediente faltante") ---------------- */
export type KitchenAlert = { id: string; itemId: string | null; label: string; note: string; by: string; at: string };

/** Kitchen tells the till (and waiters) that something ran out. Part of the Cocina module. */
export async function raiseAlert(actor: Actor, itemId: string | null, label: string, note: string) {
  const db = database();
  const m = await getModules(db);
  if (!m.cocina) fail('El módulo de Cocina no está activo');
  if (itemId && !/^[a-zA-Z0-9_-]+$/.test(itemId)) fail('Plato no válido');
  await run(db, 'INSERT INTO kitchen_alerts(tenant_id,branch_id,id,item_id,label,note,created_by,created_at) VALUES ({T},?,?,?,?,?,?,UTC_TIMESTAMP(3))',
    [scope().id, randomUUID(), itemId, label.trim().slice(0, 120), note.trim().slice(0, 200), actor.id]);
  return { ok: true as const };
}

/** Alerts nobody at the till has dismissed yet (last 12 hours). */
export async function openAlerts(conn: Conn = database()): Promise<KitchenAlert[]> {
  const m = await getModules(conn);
  if (!m.cocina) return [];
  const b = inScope('k.branch_id');
  const rows = await q<Record<string, unknown>>(conn, `SELECT k.id,k.item_id,k.label,k.note,k.created_at,${nameSql('a')} AS who FROM kitchen_alerts k LEFT JOIN accounts a ON a.id=k.created_by
    WHERE k.tenant_id={T} AND k.seen_at IS NULL AND k.created_at >= UTC_TIMESTAMP() - INTERVAL 12 HOUR${b.sql} ORDER BY k.created_at DESC LIMIT 20`, b.values);
  return rows.map((r) => ({ id: String(r['id']), itemId: (r['item_id'] as string | null) ?? null, label: String(r['label']), note: String(r['note'] ?? ''), by: r['who'] ? shortName(String(r['who'])) : '', at: iso(r['created_at'] as string)! }));
}

/** The till dismisses an alert and, if it names a dish, can mark that dish sold out in the same step. */
export async function seeAlert(actor: Actor, id: string, soldOut: boolean) {
  return tx(async (c) => {
    const [a] = await q<{ item_id: string | null }>(c, 'SELECT item_id FROM kitchen_alerts WHERE tenant_id={T} AND id=? FOR UPDATE', [id]);
    if (!a) fail('La alerta ya no existe');
    await run(c, 'UPDATE kitchen_alerts SET seen_at=COALESCE(seen_at,UTC_TIMESTAMP(3)), seen_by=COALESCE(seen_by,?) WHERE tenant_id={T} AND id=?', [actor.id, id]);
    if (soldOut && a!.item_id) await run(c, 'INSERT INTO menu_stock(tenant_id,item_id,sold_out) VALUES ({T},?,1) ON DUPLICATE KEY UPDATE sold_out=1', [a!.item_id]);
    return { ok: true as const };
  });
}

export const roles = { canUseCaja, canUseKitchen, canDeliver, canVoid, canEditMenu, canEditSite, canWait };
export const isPosError = (e: unknown): e is PosError => e instanceof PosError;
