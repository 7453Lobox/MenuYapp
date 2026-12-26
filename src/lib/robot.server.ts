/** Cloudflare Turnstile: tells people from robots when entering, signing up or asking for a password. Off until both keys are in .env. */
import { clientIp } from './tenant.server';

/** Cloudflare's keys look like 0x4AAAAAAA…; the test ones start with 1x, 2x or 3x. Anything else pasted there would lock everybody out, so it counts as not configured. */
const KEY = /^[0-3]x[\w-]{18,}$/;
const read = (k: string) => (process.env[k] ?? '').trim();
export const robotKey = () => { const site = read('TURNSTILE_SITE_KEY'), secret = read('TURNSTILE_SECRET_KEY'); return KEY.test(site) && KEY.test(secret) && site !== secret ? site : ''; };
/** Something was pasted, but it is not a pair of Turnstile keys. */
export const robotWrong = () => !robotKey() && !!(read('TURNSTILE_SITE_KEY') || read('TURNSTILE_SECRET_KEY'));
export const ROBOT_MSG = 'No pudimos confirmar que eres una persona. Espera a que aparezca el visto bueno e intenta de nuevo.';
/** Every token works once and for five minutes. */
export async function person(token: string | undefined): Promise<void> {
  if (!robotKey()) return;
  if (!token) throw new Error(ROBOT_MSG);
  let r: Response;
  try {
    const ip = clientIp();
    r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', signal: AbortSignal.timeout(6000), body: new URLSearchParams({ secret: read('TURNSTILE_SECRET_KEY'), response: token.slice(0, 2048), ...(ip && ip !== 'local' ? { remoteip: ip } : {}) }) });
    if (r.status >= 500) throw new Error(String(r.status));
  } catch {
    // Cloudflare is down: a restaurant must be able to open its till. The limits by address and by account still protect the door.
    console.error('Turnstile no responde: se dejó pasar con los límites de siempre'); return;
  }
  const d = (await r.json().catch(() => ({}))) as { success?: boolean; 'error-codes'?: string[] };
  if (d.success) return;
  const codes = d['error-codes'] ?? [];
  if (codes.some((c) => c.includes('secret'))) { console.error('Turnstile: la clave secreta no es válida'); throw new Error('La protección contra robots tiene mal su clave. Escríbenos y lo arreglamos.'); }
  throw new Error(ROBOT_MSG);
}
