/** What the browser tells about a visit, and how it is read. Pure. */
import { z } from 'zod';
export type VisitKind = 'web' | 'menu' | 'demo' | 'panel';
export const KIND_NAME: Record<VisitKind, string> = { web: 'Web de MenuyApp', menu: 'Cartas de restaurantes', demo: 'Demos', panel: 'Paneles' };
export const pingSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{16}$/), path: z.string().max(300).regex(/^\//), bye: z.boolean().optional(), model: z.string().max(40).optional(), screen: z.string().max(14).regex(/^\d{2,5}x\d{2,5}(@\d(\.\d+)?)?$/).optional(),
  touch: z.boolean().optional(), ref: z.string().max(300).optional(), tz: z.string().max(40).optional(), lang: z.string().max(10).optional(), utm: z.string().max(40).optional(),
});
export type Ping = z.infer<typeof pingSchema>;
/** Which kind of page it is and of which restaurant; the platform's own Super Admin is never counted. */
export function placeOf(path: string): { kind: VisitKind; slug: string | null; path: string } | null {
  const clean = (path.split(/[?#]/)[0] ?? '/').slice(0, 120), m = /^\/r\/([a-z0-9-]{2,40})(?:\/|$)/.exec(clean), p = /^\/panel(?:\/([a-z0-9-]{2,40}))?(?:\/|$)/.exec(clean);
  if (/^\/(superadmin|reset-password|api|_)/.test(clean)) return null;
  if (p || clean === '/mi-cuenta') return { kind: 'panel', slug: p?.[1] ?? null, path: clean };
  // The page of one order carries its private address: it is not kept.
  return m ? { kind: 'menu', slug: m[1]!, path: clean.replace(/\/pedido\/.*$/, '/pedido').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '…') } : { kind: 'web', slug: null, path: clean };
}
const SRC: [RegExp, string][] = [[/(^|\.)google\./, 'Google'], [/instagram\./, 'Instagram'], [/(facebook|fb)\./, 'Facebook'], [/tiktok\./, 'TikTok'], [/(whatsapp|wa\.me)/, 'WhatsApp'], [/bing\./, 'Bing'], [/(youtube|youtu\.be)/, 'YouTube'], [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'X'], [/(chatgpt|openai)\./, 'ChatGPT'], [/claude\.ai/, 'Claude'], [/perplexity\./, 'Perplexity'], [/gemini\./, 'Gemini']];
export function sourceOf(ref: string | undefined, own: string, browser: string, utm?: string): string {
  if (utm) return utm.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 40) || 'Directo';
  let host = ''; try { host = ref ? new URL(ref).hostname.toLowerCase() : ''; } catch { /* not an address */ }
  if (host && host !== own) return SRC.find(([re]) => re.test(host))?.[1] ?? host.replace(/^www\./, '').slice(0, 60);
  // Apps that open the page inside themselves do not say where the person came from, but their browser does.
  return ['Instagram', 'Facebook', 'TikTok', 'WhatsApp'].includes(browser) ? browser : 'Directo o QR';
}
const TZ: Record<string, string> = { 'America/Bogota': 'CO', 'America/Mexico_City': 'MX', 'America/Tijuana': 'MX', 'America/Monterrey': 'MX', 'America/Cancun': 'MX', 'America/Merida': 'MX', 'America/Hermosillo': 'MX', 'America/Chihuahua': 'MX', 'America/Mazatlan': 'MX', 'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES', 'America/Lima': 'PE', 'America/Santiago': 'CL', 'America/Caracas': 'VE', 'America/Guayaquil': 'EC', 'America/Panama': 'PA', 'America/Costa_Rica': 'CR', 'America/Guatemala': 'GT', 'America/El_Salvador': 'SV', 'America/Tegucigalpa': 'HN', 'America/Managua': 'NI', 'America/Santo_Domingo': 'DO', 'America/Puerto_Rico': 'PR', 'America/Havana': 'CU', 'America/La_Paz': 'BO', 'America/Asuncion': 'PY', 'America/Montevideo': 'UY', 'America/Buenos_Aires': 'AR', 'America/Sao_Paulo': 'BR', 'America/Bahia': 'BR', 'America/Fortaleza': 'BR', 'America/Manaus': 'BR', 'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'America/Phoenix': 'US', 'America/Toronto': 'CA', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Rome': 'IT', 'Europe/Lisbon': 'PT', 'Europe/London': 'GB' };
/** Only when the network does not tell the country. */
export const countryFromZone = (tz: string | undefined) => (tz ? TZ[tz] ?? (tz.startsWith('America/Argentina/') ? 'AR' : '') : '');
export const countryName = (c: string) => { if (!c) return 'Sin identificar'; try { return new Intl.DisplayNames('es', { type: 'region' }).of(c) ?? c; } catch { return c; } };
