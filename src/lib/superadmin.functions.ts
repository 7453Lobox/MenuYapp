import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { promoError } from './promos';

const money = z.number().int().min(0).max(100_000_000);
const planIds = z.array(z.enum(['esencial', 'pro', 'multi'])).max(3);
const moduleKeys = z.array(z.enum(['caja', 'cocina', 'mesero', 'domicilios', 'facturacion', 'ar', 'pagos'])).max(7);
const pricingSchema = z.object({
  plans: z.array(z.object({
    id: z.enum(['esencial', 'pro', 'multi']), name: z.string().trim().min(2, 'Cada plan necesita nombre').max(60), fullName: z.string().trim().max(60).optional(),
    setup: money, landingAddon: money, monthly: money, desc: z.string().trim().max(160), note: z.string().trim().max(160), features: z.array(z.string().trim().min(1).max(120)).max(20), soon: z.boolean().optional(),
  })).length(3),
  modules: z.record(z.enum(['caja', 'cocina', 'mesero', 'domicilios', 'facturacion', 'ar', 'pagos']), z.object({ price: money, desc: z.string().trim().max(200), soon: z.boolean(), plans: planIds })),
  pack: z.object({ name: z.string().trim().min(2).max(60), price: money, modules: moduleKeys }),
  discounts: z.object({ semester: z.number().int().min(0).max(90), year: z.number().int().min(0).max(90) }),
  extraBranch: z.object({ setup: money, monthly: money }),
  arSetup: money,
  arDishes: z.number().int().min(1, 'Incluye al menos un plato en 3D').max(1000),
  reminderDays: z.number().int().min(0).max(60),
});
const pricingInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('save'), pricing: pricingSchema }),
  z.object({ action: z.literal('reset') }),
]);

/** SuperAdmin only: «Planes y precios» (prices, plans, modules, pack, discounts) with a change log. */
export const pricingAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return pricingInput.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const { requireSuperadmin } = await import('./session.server');
    const actor = await requireSuperadmin();
    const { database, rows } = await import('./db.server');
    const { readPricing } = await import('./billing.server');
    const { normalizePricing, DEFAULT_PRICING } = await import('./billing');
    const db = database();
    if (data.action !== 'get') {
      const before = await readPricing(db);
      const after = data.action === 'reset' ? DEFAULT_PRICING : normalizePricing(data.pricing);
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        const conn = await db.getConnection();
        try {
          await conn.beginTransaction();
          if (data.action === 'reset') await conn.execute("DELETE FROM platform_settings WHERE `key`='pricing'");
          else await conn.execute("INSERT INTO platform_settings(`key`,value) VALUES ('pricing',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(after)]);
          await conn.execute('INSERT INTO pricing_log(id,changed_by,changed_at,before_json,after_json) VALUES (UUID(),?,UTC_TIMESTAMP(3),?,?)', [actor.id, JSON.stringify(before), JSON.stringify(after)]);
          // Keep the last 50 changes.
          await conn.execute('DELETE FROM pricing_log WHERE id NOT IN (SELECT id FROM (SELECT id FROM pricing_log ORDER BY changed_at DESC LIMIT 50) AS keep)');
          const { pricingDiff } = await import('./billing');
          const { audit } = await import('./session.server');
          await audit('pricing', data.action === 'reset' ? 'Volvió a los precios de fábrica' : '', actor.id, conn, { changes: pricingDiff(before, after).slice(0, 20).map((c) => { const [field, v] = [c.split(': ')[0]!, c.split(': ').slice(1).join(': ').split(' → ')]; return { field, from: v[0] ?? '', to: v[1] ?? '' }; }) });
          await conn.commit();
          (await import('./memo.server')).forgetMemo('sales:pricing');
        } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
      }
    }
    const [saved] = await rows<{ n: number }>(db, "SELECT COUNT(*) AS n FROM platform_settings WHERE `key`='pricing'");
    const { currentTenant } = await import('./tenant.server');
    const [sub] = currentTenant() ? await rows<{ plan: string }>(db, 'SELECT plan FROM subscriptions WHERE tenant_id={T}') : [];
    const { normalizePromos, promosDiff } = await import('./promos');
    /** Changes of promotions saved in the same log. */
    const notes = (a: { promos?: unknown }, b: { promos?: unknown }) => promosDiff(normalizePromos(a.promos), normalizePromos(b.promos));
    const log = await rows<{ changed_at: Date | string; who: string; before_json: string; after_json: string }>(db,
      "SELECT l.changed_at, COALESCE(NULLIF(a.display_name,''),a.email,'') AS who, l.before_json, l.after_json FROM pricing_log l LEFT JOIN accounts a ON a.id=l.changed_by ORDER BY l.changed_at DESC LIMIT 50");
    return {
      pricing: await readPricing(db), custom: Number(saved?.n ?? 0) > 0, plan: sub?.plan ?? 'pro',
      log: log.map((r) => ({ at: r.changed_at instanceof Date ? r.changed_at.toISOString() : new Date(`${String(r.changed_at).replace(' ', 'T')}Z`).toISOString(), who: r.who, before: normalizePricing(JSON.parse(r.before_json)), after: normalizePricing(JSON.parse(r.after_json)), notes: notes(JSON.parse(r.before_json), JSON.parse(r.after_json)) })),
    };
  });

const promoInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('save'), promo: z.object({
    id: z.string().max(36).regex(/^[\w-]*$/, 'Promoción no válida'), name: z.string().trim().max(60), kind: z.enum(['free', 'percent']), unit: z.enum(['day', 'month']), amount: z.number(),
    plans: z.array(z.enum(['esencial', 'pro', 'multi'])).max(3), from: z.string().max(10), to: z.string().max(10), on: z.boolean(), visible: z.boolean(),
  }).superRefine((p, c) => { const e = promoError(p); if (e) c.addIssue({ code: 'custom', message: e }); }) }),
  z.object({ action: z.literal('remove'), id: z.string().min(1).max(36) }),
]);
/** SuperAdmin only: «Promociones» in Planes y precios. */
export const promosAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return promoInput.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const { requireSuperadmin } = await import('./session.server');
    const actor = await requireSuperadmin();
    const m = await import('./promos.server');
    if (data.action !== 'get') { await m.changePromos(actor.id, data); await (await import('./session.server')).audit('promos', data.action === 'remove' ? 'Eliminada' : 'Guardada', actor.id, undefined, { ref: data.action === 'save' ? data.promo.name : data.id }); }
    return m.promosView();
  });

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('set'), plan: z.enum(['esencial', 'pro', 'multi']), mode: z.enum(['full', 'menu', 'landing']), bonus: z.boolean(), extraBranches: z.number().int().min(0).max(200).default(0) }),
]);

/** SuperAdmin only: plan, site mode (landing + menu, menu only, landing only) and the landing bonus. */
export const planAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data }) => {
    const { requireSuperadmin } = await import('./session.server');
    await requireSuperadmin();
    const { database, rows } = await import('./db.server');
    const { normalizeMode } = await import('./billing');
    const db = database();
    if (data.action === 'set') {
      const mode = normalizeMode(data.plan, data.mode);
      if (mode !== data.mode) throw new Error('Esa modalidad no está disponible en este plan');
      const bonus = data.plan !== 'esencial' && mode === 'full' && data.bonus;
      const cols = 'SELECT plan,site_mode,landing_bonus,extra_branches FROM subscriptions WHERE tenant_id={T}', [was] = await rows<Record<string, unknown>>(db, cols);
      const [r] = await db.execute('UPDATE subscriptions SET plan=?, site_mode=?, landing_bonus=?, extra_branches=? WHERE tenant_id={T}', [data.plan, mode, bonus ? 1 : 0, data.plan === 'multi' ? data.extraBranches : 0]) as unknown as [{ affectedRows: number }];
      if (!r.affectedRows) throw new Error('No hay una suscripción registrada');
      const [now] = await rows<Record<string, unknown>>(db, cols), { diff } = await import('./audit');
      await (await import('./session.server')).audit('plan', '', null, db, { changes: diff(was, now, { plan: 'Plan', site_mode: 'Sitio', landing_bonus: 'Landing de regalo', extra_branches: 'Sedes adicionales' }) });
      const { publish } = await import('./realtime.server'); publish({ type: 'menu' });
    }
    const [s] = await rows<{ plan: string; site_mode: string | null; landing_bonus: number | null; extra_branches: number }>(db, 'SELECT plan,site_mode,landing_bonus,extra_branches FROM subscriptions WHERE tenant_id={T}');
    if (!s) throw new Error('No hay una suscripción registrada');
    return { plan: s.plan, mode: normalizeMode(s.plan, s.site_mode), bonus: !!s.landing_bonus, extraBranches: Number(s.extra_branches) };
  });
