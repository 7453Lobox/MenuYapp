/** Super Admin → Plan y sitio → Gestionar. The role is checked in site.functions. */
import { randomUUID } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import { annualPrice, addMonths, extendPaidUntil, modulesMonthly, monthlyAmount, normalizeMode, periodDiscount, PERIODS, planLabel, type PeriodKind } from './billing';
import { normalizePayment, normalizeSub, readPricing, snapshot } from './billing.server';
import type { Payment, Subscription } from './billing.types';
import { database, rows } from './db.server';
import { freePeriod, livePromos, paymentConcept, promoBenefit, promoPrice } from './promos';
import { readPromos, usedPromos } from './promos.server';
import { extendTrial, isDay, today, type Service } from './service';
import { readService } from './site.server';

const SUB = 'SELECT plan,started_at,paid_until,cycle_end,site_mode,landing_bonus,extra_branches FROM subscriptions WHERE tenant_id={T}';
export type PayKind = PeriodKind | 'annual';
type PayMethodIn = 'efectivo' | 'transferencia' | 'breb' | 'nequi' | 'bancolombia' | 'daviplata';
export type Manage =
  | { action: 'dates'; startedAt: string; paidUntil: string; cycleEnd: string }
  | { action: 'trial'; days: number }
  | { action: 'pay'; kind: PayKind; method: PayMethodIn; amount: number; token: string; /** Promotion used, or "" to charge the usual price. */ promo: string }
  | { action: 'promo'; id: string; /** Last day shown in the confirmation. */ to: string; token: string }
  | { action: 'suspend'; reason: string; todo: string; until: string }
  | { action: 'reactivate' }
  | { action: 'maintenance'; on: boolean; title: string; text: string }
  | { action: 'close'; password: string; phrase: string };

type Conn = Parameters<typeof rows>[0];
/** What each payment costs and which date it moves, with the prices of «Planes y precios» and the contracted modules. */
async function quotes(conn: Conn, s: Subscription) {
  const { getModules } = await import('./pos.server');
  const pricing = await readPricing(conn), modules = await getModules(conn as PoolConnection);
  const live = livePromos(await readPromos(conn), s.plan, today(), await usedPromos(conn));
  const mode = normalizeMode(s.plan, s.site_mode), label = planLabel(s.plan, mode, pricing);
  const monthly = monthlyAmount(s.plan, Number(s.extra_branches ?? 0), modulesMonthly(modules, pricing), pricing);
  const list: { kind: PayKind; label: string; concept: string; months: number; amount: number; from: string; to: string; promo?: { id: string; name: string; percent: number; amount: number; concept: string } }[] = [];
  if (monthly > 0) for (const kind of ['month', 'semester', 'year'] as const) {
    const months = PERIODS[kind].months, off = periodDiscount(kind, pricing), to = extendPaidUntil(s.paid_until, months), x = promoPrice(kind, monthly, pricing, live);
    list.push({ kind, months, amount: x.base, from: addMonths(to, -months), to,
      label: months === 1 ? '1 mes' : `${months} meses${off ? ` · ${off} % de descuento` : ''}`,
      concept: paymentConcept(kind, label, off, null),
      ...(x.promo ? { promo: { id: x.promo.id, name: x.promo.name, percent: x.percent, amount: x.amount, concept: paymentConcept(kind, label, x.percent, x.promo) } } : {}) });
  }
  const to = extendPaidUntil(s.cycle_end, 12);
  list.push({ kind: 'annual', months: 12, amount: annualPrice(s.plan, mode, !!s.landing_bonus, pricing, Number(s.extra_branches ?? 0)), from: addMonths(to, -12), to, label: 'Anualidad del plan', concept: `Anualidad ${label}` });
  const free = monthly > 0 ? live.filter((p) => p.kind === 'free').map((p) => ({ id: p.id, name: p.name, benefit: promoBenefit(p), until: p.to, months: p.unit === 'month' ? p.amount : 0, ...freePeriod(p, s.paid_until, today()) })) : [];
  return { quotes: list.filter((q) => q.amount > 0), free, label, monthly };
}

export async function overview() {
  const db = database();
  const [raw] = await rows<Subscription>(db, SUB);
  if (!raw) throw new Error('No hay una suscripción registrada');
  const sub = normalizeSub(raw);
  const payments = await rows<Payment>(db, 'SELECT id,reference,invoice_no,concept,months,amount,method,status,created_at,paid_at,period_start,period_end,refunded FROM payments WHERE tenant_id={T} ORDER BY created_at DESC LIMIT 6');
  return { service: await readService(db), sub, ...(await quotes(db, sub)), payments: payments.map(normalizePayment) };
}

export async function manage(actor: { id: string; password_hash: string | null }, d: Manage) {
  if (d.action === 'close') {
    const bcrypt = await import('bcryptjs');
    if (!actor.password_hash || !(await bcrypt.compare(d.password, actor.password_hash))) throw new Error('La contraseña no es correcta');
  }
  const conn = await database().getConnection();
  try {
    await conn.beginTransaction();
    // The subscription row is the lock: two changes at once cannot overwrite each other.
    const [raw] = await rows<Subscription>(conn, `${SUB} FOR UPDATE`);
    if (!raw) throw new Error('No hay una suscripción registrada');
    const sub = normalizeSub(raw), s = await readService(conn), now = today();
    let next: Service = s;
    switch (d.action) {
      case 'dates':
        if (![d.startedAt, d.paidUntil, d.cycleEnd].every(isDay)) throw new Error('Revisa las fechas');
        if (d.paidUntil < d.startedAt || d.cycleEnd < d.startedAt) throw new Error('La desactivación y la renovación no pueden ser antes de la activación');
        await conn.execute('UPDATE subscriptions SET started_at=?,paid_until=?,cycle_end=?,updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T}', [d.startedAt, d.paidUntil, d.cycleEnd]);
        break;
      case 'trial':
        next = { ...s, state: 'trial', since: s.state === 'trial' ? s.since : now, trialEnds: extendTrial(s, d.days), reason: '', action: '', until: '' };
        break;
      case 'pay': {
        // A double tap sends the same token: the payment is registered once.
        const reference = `SA-${d.token}`;
        const [dup] = await rows<{ id: string }>(conn, 'SELECT id FROM payments WHERE tenant_id={T} AND reference=?', [reference]);
        if (dup) break;
        const q = (await quotes(conn, sub)).quotes.find((x) => x.kind === d.kind);
        if (!q) throw new Error('Ese pago no aplica en el plan actual');
        const promo = d.promo ? q.promo : undefined;
        if (d.promo && promo?.id !== d.promo) throw new Error('Esa promoción ya no está disponible. Revisa el valor y confirma de nuevo.');
        const amount = promo?.amount ?? q.amount;
        if (amount !== d.amount) throw new Error('El valor cambió. Revísalo y confirma de nuevo.');
        await conn.execute("INSERT INTO payments(tenant_id,id,reference,concept,months,amount,method,status,created_by,paid_at,period_start,period_end,notify_status,promo_id,undo_json) VALUES ({T},?,?,?,?,?,?,'paid',?,UTC_TIMESTAMP(3),?,?,'manual',?,?)",
          [randomUUID(), reference, promo?.concept ?? q.concept, q.months, amount, d.method, actor.id, q.from, q.to, promo?.id ?? null, await snapshot(conn, sub)]);
        // Digital Esencial has no monthly fee: its yearly payment moves both dates.
        if (d.kind !== 'annual') await conn.execute('UPDATE subscriptions SET paid_until=?,updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T}', [q.to]);
        else await conn.execute(`UPDATE subscriptions SET cycle_end=?${sub.plan === 'esencial' ? ',paid_until=?' : ''},updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T}`, sub.plan === 'esencial' ? [q.to, q.to] : [q.to]);
        next = { ...s, state: 'active', since: s.state === 'active' ? s.since : now, trialEnds: '', reason: '', action: '', until: '' };
        break;
      }
      case 'promo': {
        const reference = `PR-${d.token}`;
        const [dup] = await rows<{ id: string }>(conn, 'SELECT id FROM payments WHERE tenant_id={T} AND reference=?', [reference]);
        if (dup) break;
        if (s.state === 'closed') throw new Error('Primero restaura el sitio');
        const q = (await quotes(conn, sub)).free.find((x) => x.id === d.id);
        if (!q) throw new Error('Esa promoción ya no está disponible para este plan');
        if (q.to !== d.to) throw new Error('Las fechas cambiaron. Revísalas y confirma de nuevo.');
        await conn.execute("INSERT INTO payments(tenant_id,id,reference,concept,months,amount,method,status,created_by,paid_at,period_start,period_end,notify_status,promo_id,undo_json) VALUES ({T},?,?,?,?,0,'promocion','paid',?,UTC_TIMESTAMP(3),?,?,'manual',?,?)",
          [randomUUID(), reference, `${q.name} · ${q.benefit}`, q.months, actor.id, q.from, q.to, q.id, await snapshot(conn, sub)]);
        await conn.execute('UPDATE subscriptions SET paid_until=?,updated_at=UTC_TIMESTAMP(3) WHERE tenant_id={T}', [q.to]);
        next = { ...s, state: 'active', since: s.state === 'active' ? s.since : now, trialEnds: '', reason: '', action: '', until: '' };
        break;
      }
      case 'suspend':
        if (s.state === 'closed') throw new Error('Primero restaura el sitio');
        if (d.until && !isDay(d.until)) throw new Error('Revisa la fecha de reactivación');
        next = { ...s, state: 'suspended', since: s.state === 'suspended' ? s.since : now, reason: d.reason, action: d.todo, until: d.until };
        break;
      case 'reactivate':
        next = { ...s, state: 'active', since: now, trialEnds: '', reason: '', action: '', until: '' };
        break;
      case 'maintenance':
        next = { ...s, maintenance: d.on, maintTitle: d.title, maintText: d.text };
        break;
      case 'close':
        next = { ...s, state: 'closed', since: now };
        break;
    }
    if (next !== s) await conn.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'service',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(next)]);
    const what = { dates: 'Cambió las fechas', trial: 'Amplió la prueba', pay: 'Registró un pago', promo: 'Aplicó una promoción', suspend: 'Suspendió el servicio', reactivate: 'Reactivó el servicio', maintenance: next.maintenance ? 'Puso el sitio en mantenimiento' : 'Quitó el mantenimiento', close: 'Cerró el sitio' }[d.action];
    const { diff } = await import('./audit'), after = (await rows<Subscription>(conn, SUB))[0], day = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v ?? '')).slice(0, 10);
    const view = (x: Service, y: Subscription | undefined) => ({ state: x.state, trialEnds: x.trialEnds, reason: x.reason, started: day(y?.started_at), paid: day(y?.paid_until), cycle: day(y?.cycle_end) });
    await (await import('./session.server')).audit('service', what, actor.id, conn, { changes: diff(view(s, raw), view(next, after), { state: 'Estado', trialEnds: 'Fin de la prueba', reason: 'Motivo', started: 'Activación', paid: 'Pagado hasta', cycle: 'Renovación' }) });
    await conn.commit();
    const { publish } = await import('./realtime.server'); publish({ type: 'menu' });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}
