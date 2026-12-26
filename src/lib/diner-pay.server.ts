import { createHash } from 'node:crypto';
import { database, rows } from './db.server';
import { decryptSecret, encryptSecret } from './einvoice.server';
import { DINER_PAY, normalizeDinerPay, offeredPay, onlineRef, orderOfRef, payDef, payIdOf, type DinerPayConfig, type FieldKey } from './diner-pay';
import { tenant } from './tenant.server';

type Conn = Parameters<typeof rows>[0];
export type WompiKeys = { pub: string; integrity: string; events: string };
const setting = async (key: string, conn: Conn = database()) => (await rows<{ value: string | null }>(conn, 'SELECT value FROM site_settings WHERE tenant_id={T} AND `key`=?', [key]))[0]?.value ?? null;
const put = (key: string, value: string) => database().execute('INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)', [key, value]);
export async function readDinerPay(conn?: Conn): Promise<DinerPayConfig> {
  const v = await setting('diner_pay', conn);
  try { return normalizeDinerPay(v ? JSON.parse(v) : null); } catch { return normalizeDinerPay(null); }
}
export async function readWompiKeys(conn?: Conn): Promise<WompiKeys | null> {
  const v = await setting('diner_wompi', conn);
  if (!v) return null;
  try { return JSON.parse(decryptSecret(v)) as WompiKeys; } catch { return null; }
}
export const saveDinerPay = (cfg: DinerPayConfig) => put('diner_pay', JSON.stringify(normalizeDinerPay(cfg)));
export async function saveWompiKeys(k: WompiKeys | null) {
  if (k) await put('diner_wompi', encryptSecret(JSON.stringify(k)));
  else await database().execute("DELETE FROM site_settings WHERE tenant_id={T} AND `key`='diner_wompi'");
}
/** Names the cart offers now. */
export async function dinerOffer(module: boolean, conn?: Conn) {
  if (!module) return offeredPay(normalizeDinerPay(null), false, false, tenant().country);
  const [cfg, keys] = await Promise.all([readDinerPay(conn), readWompiKeys(conn)]);
  return offeredPay(cfg, true, !!keys, tenant().country);
}

export type PayInfo = { name: string; kind: 'account' | 'link' | 'wompi' | 'local'; total: number; paid: boolean; url: string; qr: string; note: string; lines: { key: FieldKey; value: string }[] };
/** How to pay one order. The accounts are only given to whoever placed it (its secret token), never in the public menu. */
export async function payInfo(token: string): Promise<PayInfo | null> {
  const db = database();
  const [o] = await rows<{ id: string; payment: string; total: number; tip: number; status: string; paid: Date | null; billed: string | null; tab: string | null }>(db,
    'SELECT id,payment,total,tip,status,online_paid_at AS paid,(SELECT r.id FROM receipts r WHERE r.tenant_id={T} AND r.id=orders.receipt_id AND r.voided_at IS NULL) AS billed,tab_id AS tab FROM orders WHERE tenant_id={T} AND client_token=? AND created_at>UTC_TIMESTAMP()-INTERVAL 24 HOUR', [token]);
  const id = o && payIdOf(o.payment);
  // In a table account it is paid with the rest of the bill, not on its own.
  if (!o || !id || o.status === 'cancelled' || (o.tab && !o.paid)) return null;
  const total = Number(o.total) + Number(o.tip), base = { name: o.payment, total, paid: !!o.paid || !!o.billed, url: '', qr: '', note: '', lines: [] };
  const { getModules } = await import('./pos.server');
  if (!(await getModules(db)).pagos) return null;
  const x = (await readDinerPay(db))[id], d = payDef(id);
  if (!x.on) return null;
  if (d.kind === 'wompi') {
    const keys = await readWompiKeys(db);
    return keys ? { ...base, kind: 'wompi', url: checkoutUrl(keys, o.id, total) } : null;
  }
  if (d.kind === 'link') return { ...base, kind: 'link', url: x.url };
  if (d.kind === 'local') return x.note ? { ...base, kind: 'local', note: x.note } : null;
  return { ...base, kind: 'account', qr: x.qr, lines: d.fields.filter((f) => x[f]).map((f) => ({ key: f, value: x[f] })) };
}
function checkoutUrl(k: WompiKeys, orderId: string, total: number) {
  const ref = onlineRef(orderId), cents = String(total * 100), sig = createHash('sha256').update(`${ref}${cents}COP${k.integrity}`).digest('hex');
  return `https://checkout.wompi.co/p/?${new URLSearchParams({ 'public-key': k.pub, currency: 'COP', 'amount-in-cents': cents, reference: ref, 'signature:integrity': sig, 'redirect-url': `${process.env['APP_ORIGIN']}/r/${tenant().slug}` })}`;
}
/** A payment already verified with Wompi. The amount must be exactly the one of the order. Safe to repeat. */
export async function markPaid(ref: string, cents: number, txId: string): Promise<'ok' | 'unknown' | 'mismatch'> {
  const id = orderOfRef(ref), db = database();
  if (!id) return 'unknown';
  const [o] = await rows<{ total: number; tip: number; token: string; code: string; paid: Date | null }>(db, 'SELECT total,tip,client_token AS token,code,online_paid_at AS paid FROM orders WHERE tenant_id={T} AND id=?', [id]);
  if (!o) return 'unknown';
  if ((Number(o.total) + Number(o.tip)) * 100 !== cents) return 'mismatch';
  if (!o.paid) {
    const [r] = await db.execute('UPDATE orders SET online_paid_at=UTC_TIMESTAMP(3),online_ref=?,updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=? AND online_paid_at IS NULL', [txId.slice(0, 100), id]);
    if ((r as { affectedRows: number }).affectedRows) {
      const { publish } = await import('./realtime.server'); publish({ type: 'orders' }); publish({ type: 'status', order: o.token });
      await (await import('./session.server')).audit('order.paid', `#${o.code}`, null, undefined, { ref: txId.slice(0, 100) });
    }
  }
  return 'ok';
}
export const ONLINE = DINER_PAY.enlinea.name;
