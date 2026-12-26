/** Creates a restaurant with everything ready: brand, template, sample menu, trial and owner. Used by the sign-up, the SuperAdmin and the demos. */
import { randomUUID } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import { samplePrice, template, TEMPLATE_IDS, type SampleDish, type TemplateId } from '@/templates/registry';
import { newDesign, variant } from '@/templates/design';
import { addMonths, TRIAL_DAYS, trialModules } from './billing';
import { DEFAULT_BRAND, normalizeBrand } from './brand';
import { country, fullPhone, type Currency } from './country';
import { database, rows } from './db.server';
import { DEFAULT_SERVICE, today } from './service';
import { shiftDay } from './dashboard';
import { RESERVED, SLUG, slugify } from './tenant';
import { withTenant, type Tenant } from './tenant.server';

export type NewRestaurant = { name: string; country: string; lang: string; template: string; /** Style of the template (one of its variants). */ style?: string | undefined; whatsapp: string; city?: string | undefined; primary?: string | undefined; logo?: string | undefined; sample: boolean; ownerId: string | null; demo?: boolean };
const PUT = 'INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)';

/** A free address for the restaurant: la-brasa, la-brasa-2… */
async function freeSlug(conn: PoolConnection, name: string): Promise<string> {
  let base = slugify(name).slice(0, 34).replace(/-+$/, '');
  if (!SLUG.test(base) || RESERVED.has(base) || base.startsWith('demo-')) base = `carta-${base || 'nueva'}`.replace('demo-', '').slice(0, 34).replace(/-+$/, '');
  const used = new Set((await rows<{ slug: string }>(conn, 'SELECT slug FROM tenants WHERE slug=? OR slug LIKE ?', [base, `${base}-%`])).map((r) => r.slug));
  for (let n = 1; ; n++) { const s = n === 1 ? base : `${base}-${n}`; if (!used.has(s)) return s; }
}
async function seedMenu(conn: PoolConnection, id: TemplateId, currency: Currency, model: SampleDish['id'] | null) {
  const m = await import('./menu.server');
  const price = (n: number) => samplePrice(n, currency);
  for (const [c, cat] of template(id).menu.entries()) {
    await m.saveCategory(conn, { id: cat.id, name: cat.name, note: cat.note, img: cat.img, visible: true, sort: c * 10 });
    for (const [n, i] of cat.items.entries()) await m.saveItem(conn, {
      id: i.id, categoryId: cat.id, name: i.name, price: price(i.price), desc: i.desc, tag: i.tag, img: i.img, visible: true, soldOut: false, sort: n * 10,
      options: (i.options ?? []).map((g) => ({ ...g, choices: g.choices.map((x) => ({ ...x, price: price(x.price) })) })),
      ...(model === i.id ? { model: { glb: '/t/3d/hamburguesa.glb', usdz: '/t/3d/hamburguesa.usdz', poster: '/t/3d/hamburguesa.webp' } } : {}),
    });
  }
}
/** Runs inside the transaction of the caller. */
export async function createTenant(conn: PoolConnection, d: NewRestaurant, fixedSlug?: string): Promise<Tenant> {
  const c = country(d.country), tpl = template(d.template), slug = fixedSlug ?? await freeSlug(conn, d.name);
  const [r] = await conn.execute('INSERT INTO tenants(slug,name,country,currency,lang,template,is_demo,created_by) VALUES (?,?,?,?,?,?,?,?)', [slug, d.name, c.code, c.currency, d.lang, tpl.id, !!d.demo, d.ownerId]) as unknown as [{ insertId: number }];
  const t: Tenant = { id: r.insertId, slug, name: d.name, country: c.code, currency: c.currency, lang: d.lang, template: tpl.id, status: 'active', demo: !!d.demo };
  await withTenant(t, async () => {
    const m = await import('./menu.server');
    if (d.ownerId) await conn.execute("INSERT INTO user_roles(tenant_id,user_id,role) VALUES ({T},?,'owner')", [d.ownerId]);
    const now = today(), ends = shiftDay(now, TRIAL_DAYS), b = tpl.brand;
    const brand = normalizeBrand({ ...DEFAULT_BRAND, name: d.name, slogan: b.slogan, tagline: b.tagline, specialty: b.specialty, whatsapp: fullPhone(d.whatsapp, c.code), city: d.city ?? '', primary: d.primary ?? '', logo: d.logo ? await m.storeImage(conn, d.logo) : '', ...(d.demo ? { city: b.city, address: b.address } : {}) });
    await conn.execute(PUT, ['brand', JSON.stringify(brand)]);
    const st = variant(d.style);
    if (st && st.tpl === tpl.id && st.id !== tpl.id) await conn.execute(PUT, ['design', JSON.stringify(newDesign(st.id))]);
    const letters = slugify(d.name).replace(/[^a-z]/g, '').slice(0, 2).toUpperCase();
    await conn.execute(PUT, ['content', JSON.stringify({ prefix: letters.length === 2 ? letters : 'MY', ...(d.sample || d.demo ? { featured: tpl.featured, combos: tpl.combos } : {}) })]);
    await conn.execute(PUT, ['modules', JSON.stringify(trialModules(await (await import('./billing.server')).readPricing(conn)))]);
    await conn.execute(PUT, ['service', JSON.stringify(d.demo ? DEFAULT_SERVICE : { ...DEFAULT_SERVICE, state: 'trial', since: now, trialEnds: ends })]);
    const until = d.demo ? addMonths(now, 1200) : ends;
    await conn.execute("INSERT INTO subscriptions(tenant_id,plan,started_at,paid_until,cycle_end,site_mode) VALUES ({T},'pro',?,?,?,'full')", [now, until, until]);
    const burger = tpl.menu.flatMap((x) => x.items).find((i) => i.name.toLowerCase().includes('hamburguesa') || i.id === 'doble-humo') ?? tpl.menu[0]?.items[0];
    if (d.sample || d.demo) await seedMenu(conn, tpl.id, c.currency, d.demo && ['brasa', 'street'].includes(tpl.id) ? burger?.id ?? null : null);
  });
  return t;
}
export async function inTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await database().getConnection();
  try { await conn.beginTransaction(); const r = await fn(conn); await conn.commit(); return r; } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

const making = new Map<string, Promise<void>>();
/** Address of the live demo of a template; it is created the first time someone opens it. */
export async function demoSlug(id: string): Promise<string> {
  const tpl = template(TEMPLATE_IDS.find((x) => x === id)), slug = `demo-${tpl.id}`;
  const exists = async () => (await rows(database(), 'SELECT id FROM tenants WHERE slug=?', [slug])).length > 0;
  if (await exists()) return slug;
  let job = making.get(slug);
  if (!job) {
    job = (async () => {
      const { normalizeProvider } = await import('./provider');
      const { readProvider } = await import('./provider.server');
      const wa = (await readProvider(database()).catch(() => normalizeProvider(null))).whatsapp;
      await inTransaction((conn) => createTenant(conn, { name: tpl.brand.name, country: 'CO', lang: 'es', template: tpl.id, whatsapp: wa, sample: true, ownerId: null, demo: true }, slug));
      (await import('./tenant.server')).forgetTenant(slug);
    })().finally(() => making.delete(slug));
    making.set(slug, job);
  }
  await job;
  return slug;
}
export const newId = randomUUID;
