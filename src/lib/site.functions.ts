import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { TEMPLATE_IDS } from '@/templates/registry';
import { PHOTO_SLOTS, PHOTO_URL, PREFIX, SECTIONS, TEXT_KEYS, TEXT_MAX, type SiteContent, type TextKey } from './content';
import type { Design } from '@/templates/design';
import { DEFAULT_LEGAL, type LegalFlags } from './legal';
import { DEFAULT_SERVICE, type PublicState } from './service';

export type SiteTenant = { slug: string; name: string; country: string; currency: string; lang: string; template: string; demo: boolean; test?: boolean };
export type SiteInfo = { tenant: SiteTenant; /** Design in force; null = the template as it comes. */ design: Design | null; /** When a scheduled design starts or ends. */ designUntil: string | null; state: PublicState; title: string; text: string; content: SiteContent; legal: LegalFlags };

/** Public: whether the site is open, in maintenance or closed, and its texts and photos. */
export const getSite = createServerFn({ method: 'GET' }).handler(async (): Promise<SiteInfo> => {
  const { markClosed, readContent, readService } = await import('./site.server');
  const { publicState } = await import('./service');
  const { tenant } = await import('./tenant.server');
  const { readLegal } = await import('./legal.server');
  const { designNow } = await import('./design.server');
  const [content, look, s, l] = await Promise.all([readContent(), designNow().catch(() => ({ design: null, until: null })), readService().catch(() => DEFAULT_SERVICE), readLegal().catch(() => DEFAULT_LEGAL)]);
  const state = publicState(s);
  if (state !== 'open') markClosed();
  const { slug, name, country, currency, lang, template, demo, test } = tenant();
  return { tenant: { slug, name, country, currency, lang, template, demo, test: !!test }, design: look.design, designUntil: look.until, state, title: s.maintTitle, text: s.maintText, content, legal: { on: l.on, alcohol: l.alcohol, since: l.since } };
});

const photo = z.union([z.string().regex(PHOTO_URL), z.string().max(3_000_000, 'La foto pesa demasiado').regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/, 'La foto no es válida')]).nullable();
const input = z.object({
  template: z.enum(TEMPLATE_IDS),
  texts: z.object(Object.fromEntries(TEXT_KEYS.map((k) => [k, z.string().trim().max(TEXT_MAX).optional()])) as Record<TextKey, z.ZodOptional<z.ZodString>>),
  prefix: z.string().trim().toUpperCase().regex(PREFIX, 'El prefijo debe tener de 1 a 4 letras, sin tildes ni números'),
  /** null goes back to the template's photo. */
  photos: z.object(Object.fromEntries(PHOTO_SLOTS.map((s) => [s, photo.optional()])) as Record<(typeof PHOTO_SLOTS)[number], z.ZodOptional<typeof photo>>),
  sections: z.array(z.object({ id: z.enum(SECTIONS), on: z.boolean() })).max(SECTIONS.length),
  featured: z.array(z.string().max(100)).max(12), combos: z.string().max(80),
});
export type ContentInput = z.infer<typeof input>;

/** Owner and administrator: template, texts, photos and sections of the page. */
export const contentAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }): Promise<SiteContent> => {
    const { requireActor } = await import('./pos.server');
    const { canEditSite } = await import('./team-rules');
    await requireActor(canEditSite);
    const { database } = await import('./db.server');
    const { readContentStrict } = await import('./site.server');
    const { storeImage } = await import('./menu.server');
    const { normalizeContent } = await import('./content');
    const { template } = await import('@/templates/registry');
    const { forgetTenant, tenant } = await import('./tenant.server');
    const { publish } = await import('./realtime.server');
    const conn = await database().getConnection();
    try {
      await conn.beginTransaction();
      const before = await readContentStrict(conn), T = template(data.template), base = normalizeContent(null, T.id);
      const photos: Record<string, string> = {};
      for (const s of PHOTO_SLOTS) {
        const p = data.photos[s];
        if (p && !p.startsWith('/t/')) photos[s] = await storeImage(conn, p);
      }
      // Only what differs from the template is saved, so a new template brings its own texts and photos.
      const texts = Object.fromEntries(TEXT_KEYS.flatMap((k) => { const v = data.texts[k]?.trim(); return v && v !== base.texts[k] ? [[k, v]] : []; }));
      // A prefix that was ever used stays known, so old codes are still found.
      const oldPrefixes = [...new Set([...before.oldPrefixes, before.prefix])].filter((x) => x !== data.prefix);
      const raw = { texts, photos, sections: data.sections, featured: data.featured, combos: data.combos, prefix: data.prefix, oldPrefixes };
      await conn.execute('INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)', ['content', JSON.stringify(raw)]);
      await conn.execute('UPDATE tenants SET template=? WHERE id={T}', [T.id]);
      const { diff } = await import('./audit');
      await (await import('./session.server')).audit('content', '', null, conn, { changes: diff({ template: tenant().template, prefix: before.prefix, ...before.texts }, { template: T.id, prefix: data.prefix, ...base.texts, ...texts }, { template: 'Plantilla', prefix: 'Prefijo de pedidos' }) });
      await conn.commit();
      forgetTenant(tenant().slug); publish({ type: 'menu' });
      return normalizeContent(raw, T.id);
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Revisa las fechas');
const optionalDay = z.union([z.literal(''), day]);
const serviceInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('get') }),
  z.object({ action: z.literal('dates'), startedAt: day, paidUntil: day, cycleEnd: day }),
  z.object({ action: z.literal('trial'), days: z.number().int().min(1, 'Escribe entre 1 y 365 días').max(365, 'Escribe entre 1 y 365 días') }),
  z.object({ action: z.literal('pay'), kind: z.enum(['month', 'semester', 'year', 'annual']), method: z.enum(['efectivo', 'transferencia', 'breb', 'nequi', 'bancolombia', 'daviplata']), amount: z.number().int().positive(), token: z.string().uuid(), promo: z.string().max(36) }),
  z.object({ action: z.literal('promo'), id: z.string().min(1).max(36), to: day, token: z.string().uuid() }),
  z.object({ action: z.literal('suspend'), reason: z.string().trim().min(3, 'Escribe el motivo').max(200), todo: z.string().trim().min(3, 'Escribe qué debe hacer el restaurante').max(300), until: optionalDay }),
  z.object({ action: z.literal('reactivate') }),
  z.object({ action: z.literal('maintenance'), on: z.boolean(), title: z.string().trim().min(3, 'Escribe el título').max(80), text: z.string().trim().min(3, 'Escribe el mensaje').max(400) }),
  z.object({ action: z.literal('close'), password: z.string().min(1, 'Escribe tu contraseña').max(72), phrase: z.literal('ELIMINAR') }),
]);

/** SuperAdmin only: «Gestionar» (trial, dates, payments, suspension, maintenance and closing). */
export const serviceAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return serviceInput.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const { requireSuperadmin } = await import('./session.server');
    const actor = await requireSuperadmin();
    const m = await import('./service.server');
    if (data.action !== 'get') await m.manage(actor, data);
    return m.overview();
  });

const igInput = z.object({ link: z.string().trim().max(200), on: z.boolean(), text: z.string().trim().max(60) });
/** «Menú Digital QR»: Instagram QR printed on the receipts. It is the same Instagram shown on the site. */
export const saveInstagram = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return igInput.parse(d); } catch { throw new Error('Revisa el enlace y la frase'); } })
  .handler(async ({ data }) => {
    const { requireActor } = await import('./pos.server');
    const { canSeeQr } = await import('./team-rules');
    await requireActor(canSeeQr);
    const { handle, instagramError, normalizeBrand } = await import('./brand');
    const bad = instagramError(data.link);
    if (bad) throw new Error(bad);
    if (data.on && !handle(data.link)) throw new Error('Escribe el Instagram del restaurante');
    const { database } = await import('./db.server');
    const { readBrand } = await import('./brand.server');
    const db = database();
    const next = normalizeBrand({ ...(await readBrand(db)), instagram: data.link, igQr: data.on, igText: data.text });
    await db.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'brand',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(next)]);
    return next;
  });
