import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { emailSchema, personName, safeErrors, strongPassword } from './access.functions';
import { dishSchema } from './ai';
import { COUNTRIES, country } from './country';
import { LANGS } from '@/i18n/langs';
import type { ServiceState } from './service';

const codes = COUNTRIES.map((c) => c.code) as [string, ...string[]];
const restaurant = z.object({
  name: z.string().trim().min(2, 'Escribe el nombre de tu restaurante').max(60), country: z.enum(codes), lang: z.enum(LANGS), template: z.string().max(20), style: z.string().max(40).optional(),
  whatsapp: z.string().trim().max(24), city: z.string().trim().max(60).optional(), primary: z.string().regex(/^(#[0-9a-f]{6})?$/i).optional(),
  logo: z.string().max(3_000_000, 'El logo pesa demasiado').regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/, 'El logo no es válido').optional(), sample: z.boolean(),
}).superRefine((d, c) => { const digits = d.whatsapp.replace(/\D/g, ''), k = country(d.country); if (!k.phone.test(digits) && !(digits.startsWith(k.dial) && k.phone.test(digits.slice(k.dial.length)))) c.addIssue({ code: 'custom', path: ['whatsapp'], message: `Revisa el WhatsApp. Ejemplo: ${k.phoneHint}` }); });
const person = z.object({ name: personName, email: emailSchema, password: strongPassword });

/** Sign-up: creates the account when there is no session, the restaurant with its trial, and signs in. */
export const createRestaurant = createServerFn({ method: 'POST' }).middleware([safeErrors])
  .inputValidator((d: unknown) => z.object({ restaurant, account: person.nullable(), dishes: z.array(dishSchema).max(400).optional(), site: z.string().max(200).optional(), robot: z.string().max(2048).optional() }).parse(d))
  .handler(async ({ data }) => {
    const s = await import('./session.server');
    s.sameOrigin(); s.noStore();
    // Field people never see: only robots fill it.
    if (data.site) throw new Error('No se pudo completar la operación');
    const { must } = await import('./rate.server');
    const { clientIp } = await import('./tenant.server');
    must(`create-ip:${clientIp()}`, 12, 60 * 60_000);
    const { createTenant, inTransaction, newId } = await import('./create.server');
    const { rows } = await import('./db.server');
    const actor = await s.sessionActor();
    if (!actor) await (await import('./robot.server')).person(data.robot);
    if (!actor && !data.account) throw new Error('Crea tu cuenta para guardar tu menú');
    const hash = !actor && data.account ? await (await import('bcryptjs')).hash(data.account.password, 12) : '';
    const out = await inTransaction(async (conn) => {
      let id = actor?.id;
      if (!id && data.account) {
        const [old] = await rows(conn, 'SELECT id FROM accounts WHERE email=? FOR UPDATE', [data.account.email]);
        if (old) throw new Error('Ese correo ya tiene una cuenta. Entra y crea tu restaurante desde ahí.');
        id = newId();
        await conn.execute('INSERT INTO accounts(id,email,display_name,password_hash,lang) VALUES (?,?,?,?,?)', [id, data.account.email, data.account.name, hash, data.restaurant.lang]);
      }
      if (actor && !actor.is_superadmin) {
        await conn.execute('SELECT id FROM accounts WHERE id=? FOR UPDATE', [actor.id]);
        const [n] = await rows<{ n: number }>(conn, 'SELECT COUNT(*) AS n FROM tenants WHERE created_by=? AND created_at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)', [actor.id]);
        if (Number(n?.n ?? 0) >= 5) throw new Error('Ya creaste varios restaurantes este mes. Escríbenos y te ayudamos con los demás.');
      }
      const t = await createTenant(conn, { ...data.restaurant, sample: data.restaurant.sample && !data.dishes?.length, ownerId: id! });
      if (data.dishes?.length) { const { withTenant } = await import('./tenant.server'), { addDishes } = await import('./menu-import.server'); await withTenant(t, () => addDishes(conn, data.dishes!)); }
      return { t, id: id! };
    });
    if (!actor) await s.issueSession({ id: out.id, session_version: 0 });
    await s.audit('restaurant.create', out.t.slug, out.id);
    return { slug: out.t.slug };
  });

const lead = z.object({ kind: z.enum(['llave', 'multi', 'ar', 'carta', 'duda']), name: z.string().trim().min(2, 'Escribe tu nombre').max(80), contact: z.string().trim().min(6, 'Escribe tu WhatsApp o tu correo').max(120), restaurant: z.string().trim().max(80).default(''), country: z.enum(codes).default('CO'), lang: z.enum(LANGS).default('es'), message: z.string().trim().max(1000).default(''), site: z.string().max(200).optional(), robot: z.string().max(2048).optional() });
/** «Solicitar diseño a medida»: saved for the SuperAdmin; the page then opens WhatsApp. */
export const sendLead = createServerFn({ method: 'POST' }).middleware([safeErrors]).inputValidator((d: unknown) => lead.parse(d)).handler(async ({ data }) => {
  const s = await import('./session.server'); s.sameOrigin(); s.noStore();
  if (data.site) return { ok: true as const };
  const { must } = await import('./rate.server');
  const { clientIp } = await import('./tenant.server');
  must(`lead:${clientIp()}`, 8, 60 * 60_000);
  await (await import('./robot.server')).person(data.robot);
  const { database } = await import('./db.server');
  await database().execute('INSERT INTO leads(id,kind,name,contact,restaurant,country,lang,message) VALUES (UUID(),?,?,?,?,?,?,?)', [data.kind, data.name, data.contact, data.restaurant, data.country, data.lang, data.message]);
  const { sendMail } = await import('./mail.server');
  const to = process.env['PAYMENT_NOTIFY_EMAIL'];
  if (to) void sendMail(to, 'Nuevo interesado en MenuYApp', `${data.name} · ${data.contact}\n${data.restaurant}\n\n${data.message}`);
  return { ok: true as const };
});

export type RestaurantRow = {
  slug: string; name: string; country: string; currency: string; template: string; demo: boolean; /** Sample of «Datos de prueba». */ test: boolean; createdAt: string; plan: string; mode: string; state: ServiceState; trialEnds: string; paidUntil: string; cycleEnd: string;
  owner: string; ownerName: string; items: number; orders30: number; ordersMonth: number; users: number; usersMax: number; lastOrder: string | null; monthly: number;
};
export type LeadRow = { id: string; kind: string; name: string; contact: string; restaurant: string; country: string; message: string; status: 'new' | 'contacted' | 'won' | 'lost'; createdAt: string };
export type PendingRow = { reference: string; concept: string; amount: number; method: string; createdAt: string; restaurant: string; slug: string; items: string[]; name: string; email: string; phone: string; review: string; note: string; via: string; proofAt: string | null };
const iso = (d: Date | string) => (d instanceof Date ? d : new Date(`${String(d).replace(' ', 'T')}Z`)).toISOString();
const day = (d: Date | string | null) => (d instanceof Date ? d.toISOString() : String(d ?? '')).slice(0, 10);

/** SuperAdmin: every restaurant of the platform. */
export const platformAdmin = createServerFn({ method: 'POST' }).middleware([safeErrors])
  .inputValidator((d: unknown) => z.discriminatedUnion('action', [
    z.object({ action: z.literal('get') }),
    z.object({ action: z.literal('lead'), id: z.string().uuid(), status: z.enum(['new', 'contacted', 'won', 'lost']) }),
    z.object({ action: z.literal('create'), restaurant, owner: person }),
  ]).parse(d))
  .handler(async ({ data }) => {
    const { requireSuperadmin, audit } = await import('./session.server');
    const actor = await requireSuperadmin();
    const { database, rows } = await import('./db.server');
    const { modulesMonthly, monthlyAmount, normalizeMode } = await import('./billing');
    const { normalizeService } = await import('./service');
    const { readPricing } = await import('./billing.server');
    const db = database();
    let created: string | null = null;
    if (data.action === 'lead') {
      const [l] = await rows<{ name: string; status: string }>(db, 'SELECT name,status FROM leads WHERE id=?', [data.id]), LABEL = { new: 'Nuevo', contacted: 'Contactado', won: 'Ganado', lost: 'Perdido' } as Record<string, string>;
      await db.execute('UPDATE leads SET status=? WHERE id=?', [data.status, data.id]);
      if (l) await audit('lead', '', actor.id, db, { ref: l.name, changes: [{ field: 'Estado', from: LABEL[l.status] ?? l.status, to: LABEL[data.status]! }] });
    }
    if (data.action === 'create') {
      const { createTenant, inTransaction, newId } = await import('./create.server');
      const hash = await (await import('bcryptjs')).hash(data.owner.password, 12);
      created = await inTransaction(async (conn) => {
        const [old] = await rows<{ id: string }>(conn, 'SELECT id FROM accounts WHERE email=? FOR UPDATE', [data.owner.email]);
        const id = old?.id ?? newId();
        // Someone who already has an account keeps their own password.
        if (!old) await conn.execute('INSERT INTO accounts(id,email,display_name,password_hash,lang) VALUES (?,?,?,?,?)', [id, data.owner.email, data.owner.name, hash, data.restaurant.lang]);
        return (await createTenant(conn, { ...data.restaurant, ownerId: id })).slug;
      });
      await audit('restaurant.create', created, actor.id);
    }
    type Raw = Omit<RestaurantRow, 'demo' | 'test' | 'createdAt' | 'state' | 'trialEnds' | 'monthly' | 'lastOrder' | 'mode' | 'usersMax'> & { limits: string | null; demo: number; test: number; createdAt: Date; lastOrder: Date | null; service: string | null; modules: string | null; extra: number; mode: string | null };
    const { CONTACT, OWNER, phoneOf } = await import('./payment-review.server'), { payItems } = await import('./billing.server');
    const { LIMITED_ROLES, normalizeLimits } = await import('./team-rules');
    const [list, leads, pending, pricing] = await Promise.all([
      rows<Raw>(db, `/*all-tenants*/ SELECT t.slug,t.name,t.country,t.currency,t.template,t.is_demo AS demo,t.is_test AS test,t.created_at AS createdAt,COALESCE(s.plan,'pro') AS plan,s.site_mode AS mode,s.paid_until AS paidUntil,s.cycle_end AS cycleEnd,COALESCE(s.extra_branches,0) AS extra,
        (SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='service') AS service,(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='modules') AS modules,
        COALESCE(a.email,'') AS owner,COALESCE(a.display_name,'') AS ownerName,(SELECT COUNT(*) FROM menu_items m WHERE m.tenant_id=t.id) AS items,
        (SELECT COUNT(*) FROM orders o WHERE o.tenant_id=t.id AND o.is_demo=0 AND o.status<>'cancelled' AND o.created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 DAY)) AS orders30,(SELECT COUNT(*) FROM orders o WHERE o.tenant_id=t.id AND o.is_demo=0 AND o.status<>'cancelled' AND o.created_at>=DATE_FORMAT(UTC_TIMESTAMP(),'%Y-%m-01')) AS ordersMonth,(SELECT COUNT(*) FROM user_roles r WHERE r.tenant_id=t.id) AS users,(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='role_limits') AS limits,(SELECT MAX(o.created_at) FROM orders o WHERE o.tenant_id=t.id AND o.is_demo=0) AS lastOrder
        FROM tenants t LEFT JOIN subscriptions s ON s.tenant_id=t.id LEFT JOIN accounts a ON a.id=(SELECT r.user_id FROM user_roles r WHERE r.tenant_id=t.id AND r.role='owner' LIMIT 1) ORDER BY t.created_at DESC LIMIT 2000`),
      rows<Omit<LeadRow, 'createdAt'> & { createdAt: Date }>(db, 'SELECT id,kind,name,contact,restaurant,country,message,status,created_at AS createdAt FROM leads ORDER BY created_at DESC LIMIT 200'),
      rows<Omit<PendingRow, 'createdAt' | 'proofAt' | 'items'> & { createdAt: Date; proofAt: Date | null; payload: unknown; brand: string | null; country: string; owned: string | null }>(db, `/*all-tenants*/ SELECT p.reference,p.concept,p.amount,p.method,p.created_at AS createdAt,p.payload,p.review,p.review_note AS note,p.proof_via AS via,p.proof_at AS proofAt,t.name AS restaurant,t.slug,t.country,${CONTACT},(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='modules') AS owned FROM payments p JOIN tenants t ON t.id=p.tenant_id ${OWNER} WHERE p.status='pending' AND p.created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 60 DAY) ORDER BY p.created_at DESC LIMIT 200`),
      readPricing(db),
    ]);
    const parse = (v: string | null): unknown => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
    const restaurants: RestaurantRow[] = list.map(({ service, modules, extra, limits, ...r }) => {
      const sv = normalizeService(parse(service));
      const paying = !r.demo && sv.state === 'active';
      return { ...r, demo: !!r.demo, test: !!r.test, createdAt: iso(r.createdAt), lastOrder: r.lastOrder ? iso(r.lastOrder) : null, mode: normalizeMode(r.plan, r.mode), paidUntil: day(r.paidUntil), cycleEnd: day(r.cycleEnd), items: Number(r.items), orders30: Number(r.orders30), ordersMonth: Number(r.ordersMonth), users: Number(r.users), usersMax: (() => { const l = normalizeLimits(parse(limits)); return LIMITED_ROLES.reduce((s, k) => s + l[k], 0); })(),
        state: sv.state, trialEnds: sv.trialEnds, monthly: paying ? monthlyAmount(r.plan, Number(extra), modulesMonthly((parse(modules) ?? {}) as Parameters<typeof modulesMonthly>[0], pricing), pricing) : 0 };
    });
    return { created, restaurants, leads: leads.map((l) => ({ ...l, createdAt: iso(l.createdAt) })), pending: pending.map(({ payload, brand, country: c, owned, ...p }): PendingRow => ({ ...p, items: payItems(payload, parse(owned) as Parameters<typeof payItems>[1], pricing), phone: phoneOf({ phone: p.phone, brand, country: c }), amount: Number(p.amount), createdAt: iso(p.createdAt), proofAt: p.proofAt ? iso(p.proofAt) : null })) };
  });
