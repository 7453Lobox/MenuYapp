import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { COUNTRIES } from './country';
import { EMAIL, HEX, NIT, TIME, waDigits } from './brand';

/** Public: name, colors, contact and hours of the restaurant. */
export const getBrand = createServerFn({ method: 'GET' }).handler(async () => {
  const { readBrand } = await import('./brand.server');
  return readBrand();
});

const text = (max: number) => z.string().trim().max(max);
const need = (max: number, msg: string) => z.string().trim().min(2, msg).max(max);
const brandSchema = z.object({
  name: need(40, 'Escribe el nombre del restaurante'), tagline: text(60), specialty: text(60), slogan: need(60, 'Escribe el eslogan'),
  legalName: text(100), notify: text(140),
  nit: text(20).refine((v) => !v || NIT.test(v), 'El NIT o la cédula no es válido. Ejemplo: 900123456-7'),
  email: text(120).refine((v) => !v || EMAIL.test(v), 'El correo no es válido'),
  primary: z.string().regex(HEX, 'El color principal no es válido').or(z.literal('')), accent: z.string().regex(HEX, 'El color de acento no es válido').or(z.literal('')),
  address: text(80), city: text(40), region: text(40),
  mapUrl: text(400).refine((v) => !v || /^https:\/\/\S+$/.test(v), 'El enlace del mapa debe empezar por https://'),
  whatsapp: z.string().max(30).transform((v) => waDigits(v)).refine((v) => /^\d{8,15}$/.test(v), 'El WhatsApp no es válido: usa el celular o el número con indicativo'),
  instagram: text(200), facebook: text(200), tiktok: text(200),
  days: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día de atención').max(7),
  open: z.string().regex(TIME, 'Revisa la hora de apertura'), close: z.string().regex(TIME, 'Revisa la hora de cierre'),
});
const input = z.object({
  brand: brandSchema,
  // logo: undefined keeps the current one, null removes it.
  logo: z.string().max(1_500_000, 'El logo pesa demasiado').regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/, 'El logo no es válido').nullable().optional(),
  country: z.string().refine((v) => COUNTRIES.some((c) => c.code === v), 'Elige el país'),
  currency: z.enum(['COP', 'MXN', 'EUR', 'USD', 'BRL']),
  lang: z.enum(['es', 'en', 'pt', 'fr', 'de', 'it']),
});

/** Owner and administrator: «Mi restaurante». */
export const brandAdmin = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => { try { return input.parse(d); } catch (e) { throw new Error(e instanceof z.ZodError ? e.issues[0]?.message ?? 'Datos no válidos' : 'Datos no válidos'); } })
  .handler(async ({ data }) => {
    const { requireActor } = await import('./pos.server');
    const { canEditSite } = await import('./team-rules');
    await requireActor(canEditSite);
    const { database, rows } = await import('./db.server');
    const { readBrand } = await import('./brand.server');
    const { normalizeBrand } = await import('./brand');
    const { storeImage } = await import('./menu.server');
    const { forgetTenant, tenant } = await import('./tenant.server');
    const { publish } = await import('./realtime.server');
    const conn = await database().getConnection();
    try {
      await conn.beginTransaction();
      const before = await readBrand(conn), t = tenant();
      if (data.currency !== t.currency) {
        // Prices already sold are in the old currency: mixing them would falsify every report.
        const [n] = await rows<{ n: number }>(conn, 'SELECT COUNT(*) AS n FROM orders WHERE tenant_id={T} AND is_demo=0');
        if (Number(n?.n ?? 0)) throw new Error('Ya tienes pedidos en la moneda actual, por eso no se puede cambiar. Escríbenos y te ayudamos.');
      }
      const logo = data.logo === undefined ? before.logo : data.logo ? await storeImage(conn, data.logo) : '';
      const next = normalizeBrand({ ...data.brand, logo, igQr: before.igQr, igText: before.igText });
      await conn.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'brand',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(next)]);
      await conn.execute('UPDATE tenants SET name=?,country=?,currency=?,lang=? WHERE id={T}', [next.name, data.country, data.currency, data.lang]);
      const { diff } = await import('./audit');
      await (await import('./session.server')).audit('brand', '', null, conn, { changes: diff({ ...before, country: t.country, currency: t.currency, lang: t.lang }, { ...next, country: data.country, currency: data.currency, lang: data.lang }, { name: 'Nombre', tagline: 'Frase', specialty: 'Especialidad', slogan: 'Eslogan', legalName: 'Razón social', nit: 'Identificación', email: 'Correo', primary: 'Color', accent: 'Acento', address: 'Dirección', city: 'Ciudad', whatsapp: 'WhatsApp', open: 'Abre', close: 'Cierra', days: 'Días', country: 'País', currency: 'Moneda', lang: 'Idioma', logo: 'Logo' }) });
      await conn.commit();
      forgetTenant(t.slug); publish({ type: 'menu' });
      return next;
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  });
