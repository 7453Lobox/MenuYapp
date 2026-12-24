import { randomUUID } from 'node:crypto';
import { readPricing } from './billing.server';
import { database, rows } from './db.server';
import { MAX_PROMOS, normalizePromos, promosDiff, promoStatus, type Promo } from './promos';
import { today } from './service';
import { currentTenant } from './tenant.server';

type Conn = Parameters<typeof rows>[0];
export async function readPromos(conn: Conn = database()): Promise<Promo[]> {
  const [r] = await rows<{ value: string | null }>(conn, "SELECT value FROM platform_settings WHERE `key`='promos'");
  try { return normalizePromos(r?.value ? JSON.parse(r.value) : null); } catch { return []; }
}
/**
 * Promotions already used. For the restaurant, a payment waiting for confirmation also counts, so the same discount
 * is not taken twice; an abandoned one frees it again (Wompi after 1 hour, transfers after 7 days).
 */
export async function usedPromos(conn: Conn = database(), pending = false): Promise<string[]> {
  if (!currentTenant()) return [];
  const list = await rows<{ promo_id: string }>(conn, `SELECT DISTINCT promo_id FROM payments WHERE tenant_id={T} AND promo_id IS NOT NULL AND (status='paid'${pending
    ? " OR (status='pending' AND created_at > UTC_TIMESTAMP(3) - INTERVAL IF(method='wompi',1,168) HOUR)" : ''})`);
  return list.map((r) => r.promo_id);
}

export type PromoChange = { action: 'save'; promo: Promo } | { action: 'remove'; id: string };
export async function changePromos(actorId: string, d: PromoChange) {
  const conn = await database().getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute("INSERT IGNORE INTO platform_settings(`key`,value) VALUES ('promos','[]')");
    await rows(conn, "SELECT value FROM platform_settings WHERE `key`='promos' FOR UPDATE");
    const before = await readPromos(conn);
    const promo = d.action === 'save' ? { ...d.promo, id: d.promo.id || randomUUID() } : null;
    const after = promo ? (before.some((p) => p.id === promo.id) ? before.map((p) => (p.id === promo.id ? promo : p)) : [...before, promo]) : before.filter((p) => d.action === 'remove' && p.id !== d.id);
    if (after.length > MAX_PROMOS) throw new Error(`Puedes tener hasta ${MAX_PROMOS} promociones. Borra una que ya no uses.`);
    if (promosDiff(before, after).length) {
      await conn.execute("INSERT INTO platform_settings(`key`,value) VALUES ('promos',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(after)]);
      // Same log as the prices, which do not change here.
      const pricing = await readPricing(conn);
      await conn.execute('INSERT INTO pricing_log(id,changed_by,changed_at,before_json,after_json) VALUES (UUID(),?,UTC_TIMESTAMP(3),?,?)', [actorId, JSON.stringify({ ...pricing, promos: before }), JSON.stringify({ ...pricing, promos: after })]);
      await conn.execute('DELETE FROM pricing_log WHERE id NOT IN (SELECT id FROM (SELECT id FROM pricing_log ORDER BY changed_at DESC LIMIT 50) AS keep)');
    }
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}
export async function promosView() {
  const db = database(), [list, used] = await Promise.all([readPromos(db), usedPromos(db)]), day = today();
  return { promos: list.map((p) => ({ ...p, status: promoStatus(p, day, used) })), day };
}
