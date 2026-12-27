import { database, rows } from './db.server';
import { addMonths, extendPaidUntil, MODULE_KEYS, MODULE_NAME, normalizePricing, planLabel, type Modules, type PlanId, type Pricing, type SiteMode } from './billing';
import type { Payment, Subscription } from './billing.types';

/** Prices in force: what the SuperAdmin saved in «Planes y precios», over the factory values. */
export async function readPricing(conn: Parameters<typeof rows>[0] = database()): Promise<Pricing> {
  try {
    const [r] = await rows<{ value: string | null }>(conn, "SELECT value FROM platform_settings WHERE `key`='pricing'");
    return normalizePricing(r?.value ? JSON.parse(r.value) : null);
  } catch { return normalizePricing(null); }
}

export async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export const dateOnly = (v: string | Date) => v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
export const dateTime = (v: string | Date) => v instanceof Date ? v.toISOString() : new Date(String(v).includes('T') ? String(v) : `${String(v).replace(' ', 'T')}Z`).toISOString();
export const normalizeSub = (s: Subscription): Subscription => ({...s, started_at:dateOnly(s.started_at), paid_until:dateOnly(s.paid_until), cycle_end:dateOnly(s.cycle_end)});
export const normalizePayment = (p: Payment): Payment => ({...p, amount:Number(p.amount), refunded:Number(p.refunded ?? 0), reverse_note:p.reverse_note ?? '', reversed_at:p.reversed_at ? dateTime(p.reversed_at) : null, months:Number(p.months), invoice_no:Number(p.invoice_no), created_at:dateTime(p.created_at), paid_at:p.paid_at ? dateTime(p.paid_at) : null, period_start:p.period_start ? dateOnly(p.period_start) : null, period_end:p.period_end ? dateOnly(p.period_end) : null});

/** How the service was before a payment, so that voiding it leaves everything as it was. */
export type Undo = { plan: string; mode: string; extra: number; bonus: boolean; started: string; paid: string; cycle: string; modules: Partial<Modules>; service: import('./service').Service };
export async function snapshot(conn: Parameters<typeof rows>[0], s: Subscription): Promise<string> {
  const list = await rows<{ key: string; value: string | null }>(conn, "SELECT `key`,value FROM site_settings WHERE tenant_id={T} AND `key` IN ('modules','service')"), get = (k: string): unknown => { try { return JSON.parse(list.find((x) => x.key === k)?.value ?? 'null'); } catch { return null; } };
  const { normalizeService } = await import('./service');
  return JSON.stringify({ plan: s.plan, mode: s.site_mode ?? 'full', extra: Number(s.extra_branches ?? 0), bonus: !!s.landing_bonus, started: s.started_at, paid: s.paid_until, cycle: s.cycle_end, modules: (get('modules') ?? {}) as Partial<Modules>, service: normalizeService(get('service')) } satisfies Undo);
}
/** What a payment gives once it is confirmed, besides months: a plan and its modules, or modules added in the middle of a month. */
export type Payload = { plan?: { plan: PlanId; mode: SiteMode; extraBranches: number }; modules?: Modules };
/** What a payment waiting for confirmation will switch on, in words. A plan lists everything; modules only the new ones. */
export function payItems(raw: unknown, owned: Partial<Modules> | null, pr: Pricing): string[] {
  let p: Payload = {};
  try { p = ((typeof raw === 'string' ? JSON.parse(raw) : raw) ?? {}) as Payload; } catch { /* unreadable: only the concept is shown */ }
  const out = p.plan ? [`Plan ${planLabel(p.plan.plan, p.plan.mode, pr)}`] : [];
  if (p.plan?.extraBranches) out.push(`${p.plan.extraBranches + 1} sedes`);
  return [...out, ...MODULE_KEYS.filter((k) => p.modules?.[k] && (p.plan || !owned?.[k])).map((k) => MODULE_NAME[k])];
}
/** The payment provider and the SuperAdmin only know the reference: it says which restaurant paid. */
export async function applyPayment(reference: string, automatic?: { amountInCents: number; currency: string }) {
  const { tenantById, withTenant } = await import('./tenant.server');
  const [found] = await rows<{ tenant_id: number }>(database(), '/*all-tenants*/ SELECT tenant_id FROM payments WHERE reference=?', [reference]);
  const t = found ? await tenantById(Number(found.tenant_id)) : null;
  if (!t) throw new Error('No se encontró el pago');
  return withTenant(t, () => applyHere(reference, automatic));
}
/** Lock subscription first so concurrent different payments cannot lose months. */
async function applyHere(reference: string, automatic?: { amountInCents: number; currency: string }) {
  const conn = await database().getConnection();
  try {
    await conn.beginTransaction();
    const [raw] = await rows<Subscription>(conn, 'SELECT plan,started_at,paid_until,cycle_end,site_mode,landing_bonus,extra_branches FROM subscriptions WHERE tenant_id={T} FOR UPDATE');
    if (!raw) throw new Error('No se encontró la suscripción');
    const [p] = await rows<Payment & { payload: unknown }>(conn, 'SELECT * FROM payments WHERE tenant_id={T} AND reference=? FOR UPDATE', [reference]);
    if (!p) throw new Error('No se encontró el pago');
    if (!automatic && p.method === 'wompi') throw new Error('Wompi confirma este pago automáticamente');
    if (p.status !== 'pending' || (automatic ? p.method !== 'wompi' || Number(p.amount)*100 !== automatic.amountInCents || automatic.currency !== 'COP' : p.method === 'wompi')) {
      await conn.rollback(); return false;
    }
    const sub = normalizeSub(raw), payload = (typeof p.payload === 'string' ? JSON.parse(p.payload) : p.payload ?? {}) as Payload;
    const undo = await snapshot(conn, sub), { today, normalizeService } = await import('./service');
    const now = today();
    let from = now, until = now;
    if (payload.plan) {
      // A plan starts today; the menu-only yearly plan has no monthly fee, so both dates are the year.
      const { plan, mode, extraBranches } = payload.plan, cycle = addMonths(now, 12);
      until = plan === 'esencial' ? cycle : addMonths(now, 1);
      await conn.execute('UPDATE subscriptions SET plan=?,site_mode=?,extra_branches=?,landing_bonus=0,started_at=?,paid_until=?,cycle_end=?,updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T}', [plan, mode, extraBranches, now, until, cycle]);
    } else if (Number(p.months) > 0) {
      until = extendPaidUntil(sub.paid_until, Number(p.months)); from = addMonths(until, -Number(p.months));
      await conn.execute('UPDATE subscriptions SET paid_until=?,updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T}', [until]);
    }
    const put = 'INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)';
    if (payload.modules) await conn.execute(put, ['modules', JSON.stringify(payload.modules)]);
    const [sv] = await rows<{ value: string | null }>(conn, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='service'");
    const service = normalizeService(sv?.value ? JSON.parse(sv.value) : null);
    // Paying a plan or a month ends the trial and lifts a suspension; a closed site is only restored by the SuperAdmin.
    if (service.state !== 'closed' && service.state !== 'active' && (payload.plan || Number(p.months) > 0)) {
      await conn.execute(put, ['service', JSON.stringify({ ...service, state: 'active', since: now, trialEnds: '', reason: '', action: '', until: '' })]);
    }
    await conn.execute("UPDATE payments SET status='paid',review='',review_note='',paid_at=UTC_TIMESTAMP(3),period_start=?,period_end=?,undo_json=? WHERE tenant_id={T} AND id=?", [from, until, undo, p.id]);
    await conn.commit(); return true;
  } catch(e) { await conn.rollback(); throw e; } finally { conn.release(); }
}
