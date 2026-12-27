/** Sign in with Google, Facebook or Apple (OAuth 2, authorization code with PKCE where the provider supports it). */
import { createHash, createPrivateKey, randomBytes, randomUUID, sign } from 'node:crypto';
import { getCookie, setCookie } from '@tanstack/react-start/server';
import { database, rows } from './db.server';
import { appOrigin, audit, invalidate, issueSession, myRestaurants } from './session.server';
import { SLUG } from './tenant';
import type { Provider } from './social';

const env = (k: string) => process.env[k] ?? '';
const NEED: Record<Provider, string[]> = {
  google: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'], facebook: ['FACEBOOK_CLIENT_ID', 'FACEBOOK_CLIENT_SECRET'],
  apple: ['APPLE_CLIENT_ID', 'APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY'],
};
export const ready = (p: Provider) => NEED[p].every((k) => !!env(k));
const back = (p: Provider) => `${appOrigin()}/api/auth/${p}`;
const COOKIE = 'my_oauth', b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');
type State = { p: Provider; s: string; v: string; n: string; to: string };
// Apple answers with a form sent from its own site, so this short-lived cookie must travel there.
const cookie = (p: Provider) => ({ httpOnly: true, secure: appOrigin().startsWith('https:'), sameSite: (p === 'apple' ? 'none' : 'lax') as 'none' | 'lax', path: '/api/auth', maxAge: 600 });
/** Only pages of ours: never an address that comes from outside. */
export const safeNext = (v: string | null) => (v && (/^\/(ingresar|panel|mi-cuenta|((en|pt|fr|de|it)\/)?crear)$/.test(v) || (/^\/panel\/[^/]+$/.test(v) && SLUG.test(v.split('/')[2]!))) ? v : '/ingresar');

export function begin(p: Provider, next: string | null): string {
  const st: State = { p, s: randomBytes(24).toString('hex'), v: randomBytes(32).toString('base64url'), n: randomBytes(16).toString('hex'), to: safeNext(next) };
  setCookie(COOKIE, b64(JSON.stringify(st)), cookie(p));
  const q = { client_id: env(`${p.toUpperCase()}_CLIENT_ID`), redirect_uri: back(p), response_type: 'code', state: st.s };
  const pkce = { code_challenge: createHash('sha256').update(st.v).digest('base64url'), code_challenge_method: 'S256' };
  if (p === 'google') return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ ...q, ...pkce, scope: 'openid email profile', nonce: st.n, prompt: 'select_account' })}`;
  if (p === 'facebook') return `https://www.facebook.com/v21.0/dialog/oauth?${new URLSearchParams({ ...q, scope: 'email,public_profile' })}`;
  return `https://appleid.apple.com/auth/authorize?${new URLSearchParams({ ...q, scope: 'name email', response_mode: 'form_post', nonce: st.n })}`;
}

type Person = { subject: string; email: string; verified: boolean; name: string };
async function json(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  const d = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error('El proveedor no respondió');
  return d;
}
const post = (url: string, d: Record<string, string>) => json(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: new URLSearchParams(d) });
function appleSecret(): string {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: 'ES256', kid: env('APPLE_KEY_ID') })), body = b64(JSON.stringify({ iss: env('APPLE_TEAM_ID'), iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: env('APPLE_CLIENT_ID') }));
  return `${head}.${body}.${b64(sign('sha256', Buffer.from(`${head}.${body}`), { key: createPrivateKey(env('APPLE_PRIVATE_KEY').replace(/\\n/g, '\n')), dsaEncoding: 'ieee-p1363' }))}`;
}
/** The identity comes straight from the provider's token address over HTTPS; issuer, audience, date and nonce are checked anyway. */
function idToken(raw: unknown, iss: string[], aud: string, nonce: string): Record<string, unknown> {
  const c = JSON.parse(Buffer.from(String(raw).split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;
  if (!iss.includes(String(c['iss'])) || c['aud'] !== aud || Number(c['exp']) * 1000 < Date.now() || c['nonce'] !== nonce) throw new Error('Identidad no válida');
  return c;
}
async function person(p: Provider, code: string, st: State, user: string | null): Promise<Person> {
  const base = { client_id: env(`${p.toUpperCase()}_CLIENT_ID`), redirect_uri: back(p), code, grant_type: 'authorization_code' };
  if (p === 'facebook') {
    const t = await post('https://graph.facebook.com/v21.0/oauth/access_token', { ...base, client_secret: env('FACEBOOK_CLIENT_SECRET') });
    const token = String(t['access_token'] ?? ''), proof = (await import('node:crypto')).createHmac('sha256', env('FACEBOOK_CLIENT_SECRET')).update(token).digest('hex');
    const me = await json(`https://graph.facebook.com/v21.0/me?${new URLSearchParams({ fields: 'id,name,email', access_token: token, appsecret_proof: proof })}`);
    return { subject: String(me['id'] ?? ''), email: String(me['email'] ?? '').toLowerCase(), verified: false, name: String(me['name'] ?? '') };
  }
  const google = p === 'google';
  const t = await post(google ? 'https://oauth2.googleapis.com/token' : 'https://appleid.apple.com/auth/token', { ...base, client_secret: google ? env('GOOGLE_CLIENT_SECRET') : appleSecret(), ...(google ? { code_verifier: st.v } : {}) });
  const c = idToken(t['id_token'], google ? ['https://accounts.google.com', 'accounts.google.com'] : ['https://appleid.apple.com'], base.client_id, st.n);
  let name = String(c['name'] ?? '');
  // Apple sends the name only the first time, next to the code.
  if (!google && user) try { const n = (JSON.parse(user) as { name?: { firstName?: string; lastName?: string } }).name; name = [n?.firstName, n?.lastName].filter(Boolean).join(' '); } catch { /* no name */ }
  return { subject: String(c['sub'] ?? ''), email: String(c['email'] ?? '').toLowerCase(), verified: c['email_verified'] === true || c['email_verified'] === 'true', name };
}

export class SocialError extends Error {}
/** Finishes the sign-in and returns the page to open. */
export async function finish(p: Provider, q: URLSearchParams): Promise<string> {
  let st: State | null = null;
  try { st = JSON.parse(Buffer.from(getCookie(COOKIE) ?? '', 'base64url').toString('utf8')) as State; } catch { /* missing */ }
  setCookie(COOKIE, '', { ...cookie(p), maxAge: 0 });
  if (q.get('error')) throw new SocialError('cancelado');
  const code = q.get('code');
  if (!st || st.p !== p || !st.s || st.s !== q.get('state') || !code) throw new SocialError('vencido');
  const who = await person(p, code, st, q.get('user'));
  if (!who.subject) throw new SocialError('sin-datos');
  const db = database();
  type Acc = { id: string; session_version: number; is_superadmin: boolean };
  let [acc] = await rows<Acc>(db, 'SELECT a.id,a.session_version,a.is_superadmin FROM identities i JOIN accounts a ON a.id=i.user_id WHERE i.provider=? AND i.subject=?', [p, who.subject]);
  if (!acc) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(who.email)) throw new SocialError('sin-correo');
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [old] = await rows<Acc & { email_verified_at: unknown; created_in: number | null }>(conn, 'SELECT id,session_version,is_superadmin,email_verified_at,created_in FROM accounts WHERE email=? FOR UPDATE', [who.email]);
      if (old) {
        // Joining an existing account needs an address the provider has verified, and never the platform's own account.
        if (!who.verified || old.is_superadmin) throw new SocialError('usa-clave');
        if (!old.email_verified_at && !old.created_in) {
          // Someone could have signed up earlier with an address that was not theirs: that password stops working.
          await conn.execute('UPDATE accounts SET password_hash=NULL,temp_until=NULL WHERE id=?', [old.id]);
          await invalidate(conn, old.id); old.session_version += 1;
        }
        await conn.execute('UPDATE accounts SET email_verified_at=COALESCE(email_verified_at,UTC_TIMESTAMP()) WHERE id=?', [old.id]);
        acc = old;
      } else {
        acc = { id: randomUUID(), session_version: 0, is_superadmin: false };
        await conn.execute('INSERT INTO accounts(id,email,display_name,email_verified_at) VALUES (?,?,?,?)', [acc.id, who.email, who.name.slice(0, 60) || null, who.verified ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null]);
      }
      await conn.execute('INSERT INTO identities(provider,subject,user_id) VALUES (?,?,?)', [p, who.subject, acc.id]);
      await conn.commit();
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  }
  const [guard] = await rows<{ blocked: number; totp: string | null }>(db, 'SELECT blocked,totp FROM accounts WHERE id=?', [acc.id]);
  if (guard?.blocked) { await audit('login.denied', p, acc.id); throw new SocialError('bloqueada'); }
  // With the second step on, only the password plus the code open the panel.
  if (guard?.totp) throw new SocialError('usa-clave');
  await db.execute('UPDATE accounts SET last_sign_in=UTC_TIMESTAMP() WHERE id=?', [acc.id]);
  await issueSession(acc); await audit('login.social', p, acc.id);
  // Someone without a restaurant came to create one.
  return st.to === '/ingresar' && !(await myRestaurants(acc.id)).length ? '/crear' : st.to;
}
