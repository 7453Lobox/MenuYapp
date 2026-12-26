/** Second step with an authenticator app (RFC 6238: SHA-1, six digits, 30 seconds). */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { decryptSecret, encryptSecret } from './einvoice.server';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => [...randomBytes(32)].map((b) => ABC[b % 32]).join('');
const bytes = (s: string) => { let bits = 0, n = 0; const out: number[] = []; for (const c of s) { n = (n << 5) | ABC.indexOf(c); bits += 5; if (bits >= 8) { bits -= 8; out.push((n >> bits) & 255); } } return Buffer.from(out); };
export function codeAt(secret: string, step: number): string {
  const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', bytes(secret)).update(m).digest(), o = h[19]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** A code works once, so nobody can reuse one they saw. */
const used = new Map<string, number>();
export function checkSecret(user: string, secret: string, code: string, now = Date.now()): boolean {
  const c = code.replace(/\D/g, ''); if (c.length !== 6) return false;
  const step = Math.floor(now / 30_000);
  for (const s of [step, step - 1, step + 1]) {
    if (s <= (used.get(user) ?? 0) || !timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(c))) continue;
    used.set(user, s); return true;
  }
  return false;
}
export const checkCode = (user: string, box: string, code: string) => { try { return checkSecret(user, decryptSecret(box), code); } catch { return false; } };
export const hide = encryptSecret, reveal = decryptSecret;
export const otpUrl = (secret: string, email: string) => `otpauth://totp/MenuyApp:${encodeURIComponent(email)}?secret=${secret}&issuer=MenuyApp`;

/** Backup codes for the day the phone is lost: each one works once and only its fingerprint is kept. */
export const newCodes = () => Array.from({ length: 8 }, () => { const s = [...randomBytes(10)].map((b) => ABC[b % 32]).join(''); return `${s.slice(0, 5)}-${s.slice(5)}`; });
export const codeHash = (c: string) => createHmac('sha256', process.env['FE_SECRET_KEY'] ?? '').update(c.toUpperCase().replace(/[^A-Z2-7]/g, '')).digest('hex');
/** The codes left after using this one, or null when it is not a valid backup code. */
export const findBackup = (saved: string | null, code: string): { left: string[] } | null => {
  let list: string[] = []; try { list = JSON.parse(saved ?? '[]') as string[]; } catch { return null; }
  if (code.replace(/[^A-Za-z2-7]/g, '').length !== 10) return null;
  const h = codeHash(code); return list.includes(h) ? { left: list.filter((x) => x !== h) } : null;
};
