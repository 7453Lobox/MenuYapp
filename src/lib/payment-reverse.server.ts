/**
 * Undoing a payment already confirmed. Two different things:
 * - Void: it was registered by mistake, no money came in. It stops counting and what it gave is taken back.
 * - Refund: the money did come in and is given back, all or part. The transfer itself is made by the person from the bank or from Wompi; here it is recorded.
 * The row is never deleted, so its number, its reason and who did it stay in the history.
 */
import { addMonths, MODULE_KEYS, MODULE_NAME, planLabel, toggleModule, type Modules } from './billing';
import { normalizePayment, normalizeSub, readPricing, type Payload, type Undo } from './billing.server';
import type { Payment, Subscription } from './billing.types';
import { database, rows } from './db.server';
import { cop } from './money';
import { canRefund, canVoid, reverseText, type Reverse } from './payment-reverse';
import { publish } from './realtime.server';
import { inForce, type Service } from './service';
import { audit } from './session.server';
import { readService } from './site.server';
import { findTenant, withTenant, type Tenant } from './tenant.server';

type Conn = Parameters<typeof rows>[0];
type Row = Payment & { payload: unknown; undo_json: string | null };
const SUB = 'SELECT plan,started_at,paid_until,cycle_end,site_mode,landing_bonus,extra_branches FROM subscriptions WHERE tenant_id={T}';
const json = <T>(v: unknown): T | null => { try { return ((typeof v === 'string' ? JSON.parse(v) : v) ?? null) as T | null; } catch { return null; } };

type Back = { sub: Subscription; modules: Modules; service: Service; changes: import('./audit').Change[]; note: string };
/** How the restaurant is left without what this payment gave. Nothing is written here: the same result is shown before confirming. */
async function takeBack(conn: Conn, p: Payment & { payload: unknown; undo_json: string | null }, raw: Subscription): Promise<Back> {
  const { getModules } = await import('./pos.server'), { diff } = await import('./audit');
  const pricing = await readPricing(conn), was = normalizeSub(raw), service = await readService(conn), modules = await getModules(conn as never);
  const undo = json<Undo>(p.undo_json), payload = json<Payload>(p.payload) ?? {};
  const [later] = await rows<{ n: number }>(conn, "SELECT COUNT(*) AS n FROM payments WHERE tenant_id={T} AND status='paid' AND paid_at>(SELECT x.paid_at FROM payments x WHERE x.id=?)", [p.id]);
  const last = !Number(later?.n ?? 0), sub = { ...was };
  let mods = { ...modules }, sv = service, note = '';
  if (payload.plan) {
    if (undo && last) {
      Object.assign(sub, { plan: undo.plan, site_mode: undo.mode, extra_branches: undo.extra, landing_bonus: undo.bonus, started_at: undo.started, paid_until: undo.paid, cycle_end: undo.cycle });
    } else if (last && p.period_start && was.paid_until === p.period_end) sub.paid_until = p.period_start;
    else note = 'Después de este pago hubo otros, así que el plan actual no se toca. Si hace falta, ajústalo en «Plan y sitio».';
  } else if (Number(p.months) > 0 && p.period_start && p.period_end) {
    // Each payment moved one date: it is found by the day it left.
    if (was.paid_until === p.period_end) { sub.paid_until = p.period_start; if (was.plan === 'esencial' && was.cycle_end === p.period_end) sub.cycle_end = p.period_start; }
    else if (was.cycle_end === p.period_end) sub.cycle_end = p.period_start;
    else if (/^Anualidad /.test(p.concept)) sub.cycle_end = addMonths(was.cycle_end, -Number(p.months));
    else sub.paid_until = addMonths(was.paid_until, -Number(p.months));
  } else if (p.period_start && p.period_end && was.paid_until === p.period_end && p.period_start !== p.period_end) sub.paid_until = p.period_start;
  if (payload.modules) {
    if (undo && last) { for (const k of MODULE_KEYS) if (payload.modules[k] && mods[k] && !undo.modules[k]) mods = toggleModule(mods, k, false); }
    else if (!note) note = 'Los módulos que dio este pago siguen encendidos. Si hace falta, apágalos en «Módulos».';
  }
  // A trial or a suspension that this payment had ended comes back.
  if (undo && last && service.state === 'active' && undo.service.state !== 'active') sv = { ...undo.service, maintenance: service.maintenance, maintTitle: service.maintTitle, maintText: service.maintText };
  const day = (v: string) => new Date(`${v}T12:00:00Z`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const STATE = { active: 'Activo', trial: 'En prueba', suspended: 'Suspendido', closed: 'Cerrado' };
  const view = (s: Subscription, m: Modules, x: Service) => ({ Plan: planLabel(s.plan as never, (s.site_mode ?? 'full') as never, pricing), 'Pagado hasta': day(s.paid_until), Renovación: day(s.cycle_end), Módulos: MODULE_KEYS.filter((k) => m[k]).map((k) => MODULE_NAME[k]).join(', '), Estado: STATE[inForce(x).state] });
  return { sub, modules: mods, service: sv, note, changes: diff(view(was, modules, service), view(sub, mods, sv)) };
}
async function tenantOf(reference: string): Promise<Tenant> {
  const [r] = await rows<{ slug: string }>(database(), '/*all-tenants*/ SELECT t.slug FROM payments p JOIN tenants t ON t.id=p.tenant_id WHERE p.reference=?', [reference]), t = r ? await findTenant(r.slug) : null;
  if (!t) throw new Error('No se encontró el pago');
  return t;
}
const read = async (conn: Conn, reference: string, lock = '') => { const [r] = await rows<Row>(conn, `SELECT * FROM payments WHERE tenant_id={T} AND reference=?${lock}`, [reference]); if (!r) throw new Error('No se encontró el pago'); return { ...normalizePayment(r), payload: r.payload, undo_json: r.undo_json }; };

/** What would change, to show it before confirming. */
export async function preview(reference: string) {
  return withTenant(await tenantOf(reference), async () => {
    const db = database(), p = await read(db, reference), [raw] = await rows<Subscription>(db, SUB);
    const back = raw ? await takeBack(db, p, raw) : null;
    return { changes: back?.changes ?? [], note: back?.note ?? '' };
  });
}
export async function reverse(actorId: string, d: Reverse) {
  const t = await tenantOf(d.reference), db = database();
  const p = await withTenant(t, async () => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      // Same lock as a payment being confirmed: one change to the service at a time.
      const [raw] = await rows<Subscription>(conn, `${SUB} FOR UPDATE`), p = await read(conn, d.reference, ' FOR UPDATE');
      if (p.refunded !== d.was || p.status !== 'paid') throw new Error('Este pago cambió hace un momento. Míralo de nuevo antes de seguir.');
      const why = d.kind === 'void' ? canVoid(p) : canRefund(p);
      if (why) throw new Error(why);
      const left = p.amount - p.refunded, amount = d.kind === 'refund' ? d.amount : 0;
      if (d.kind === 'refund' && amount > left) throw new Error(`Puedes devolver hasta ${cop(left)}.`);
      const back = d.takeBack && raw ? await takeBack(conn, p, raw) : null, whole = d.kind === 'refund' && amount === left;
      if (d.kind === 'void') await conn.execute("UPDATE payments SET status='voided',reversed_at=UTC_TIMESTAMP(3),reversed_by=?,reverse_note=? WHERE tenant_id={T} AND id=?", [actorId, d.note, p.id]);
      else await conn.execute('UPDATE payments SET status=?,refunded=refunded+?,reversed_at=UTC_TIMESTAMP(3),reversed_by=?,reverse_note=?,refund_via=?,refund_ref=? WHERE tenant_id={T} AND id=?', [whole ? 'refunded' : 'paid', amount, actorId, d.note, d.via, d.ref, p.id]);
      if (back) {
        const s = back.sub, put = 'INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)';
        await conn.execute('UPDATE subscriptions SET plan=?,site_mode=?,extra_branches=?,landing_bonus=?,started_at=?,paid_until=?,cycle_end=?,updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T}', [s.plan, s.site_mode ?? 'full', Number(s.extra_branches ?? 0), s.landing_bonus ? 1 : 0, s.started_at, s.paid_until, s.cycle_end]);
        await conn.execute(put, ['modules', JSON.stringify(back.modules)]); await conn.execute(put, ['service', JSON.stringify(back.service)]);
      }
      const money = d.kind === 'refund' ? [{ field: 'Devuelto', from: cop(p.refunded), to: cop(p.refunded + amount) }] : [{ field: 'Estado del pago', from: 'Pagado', to: 'Anulado' }];
      await audit(d.kind === 'void' ? 'payment.void' : 'payment.refund', `${p.concept} · ${cop(d.kind === 'refund' ? amount : p.amount)} · ${d.note}`.slice(0, 300), actorId, conn, { ref: d.reference, tenant: t.id, changes: [...money, ...(back?.changes ?? [])] });
      await conn.commit();
      return { ...p, back: amount };
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  });
  publish({ type: 'billing' }, t.id); publish({ type: 'menu' }, t.id);
  const desk = await import('./payment-review.server'), c = d.tell ? await desk.contact(d.reference) : null;
  if (!c) return null;
  const m = reverseText({ name: c.name, restaurant: c.restaurant, reference: d.reference, concept: p.concept, note: d.note, amount: p.back, kind: d.kind, via: d.kind === 'refund' ? d.via : '' });
  // The change is already saved: a problem with the message must not look like a failed one.
  try { return await desk.send(c, m); } catch { console.error('No se pudo preparar el aviso'); return null; }
}
