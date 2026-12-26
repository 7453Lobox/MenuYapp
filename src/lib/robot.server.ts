/** Cloudflare Turnstile: tells people from robots when entering, signing up or asking for a password. Off until both keys are in .env. */
import { clientIp } from './tenant.server';

export const robotKey = () => (process.env['TURNSTILE_SITE_KEY'] && process.env['TURNSTILE_SECRET_KEY'] ? process.env['TURNSTILE_SITE_KEY'] : '');
export const ROBOT_MSG = 'No pudimos confirmar que eres una persona. Espera a que aparezca el visto bueno e intenta de nuevo.';
/** Every token works once and for five minutes. */
export async function person(token: string | undefined): Promise<void> {
  if (!robotKey()) return;
  if (!token) throw new Error(ROBOT_MSG);
  let r: Response;
  try {
    const ip = clientIp();
    r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', signal: AbortSignal.timeout(6000), body: new URLSearchParams({ secret: process.env['TURNSTILE_SECRET_KEY']!, response: token.slice(0, 2048), ...(ip && ip !== 'local' ? { remoteip: ip } : {}) }) });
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
