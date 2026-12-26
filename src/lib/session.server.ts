/** Accounts and sessions. An account is a person; `user_roles` says what that person may do in each restaurant. */
import { getCookie, getRequest, setCookie, setResponseHeader } from '@tanstack/react-start/server';
import { createHash, randomBytes } from 'node:crypto';
import { database, rows } from './db.server';
import type { Change } from './audit';
import { origin } from './origin.server';
import { currentTenant, requestCtx } from './tenant.server';
import type { TeamRole } from './team-rules';

export const COOKIE = 'my_session';
export const HOURS = 12;
type Conn = Parameters<typeof rows>[0];
export const sha = (v: string) => createHash('sha256').update(v).digest('hex');
export type Account = { id: string; email: string; display_name: string | null; password_hash: string | null; session_version: number; is_superadmin: boolean };
/** Role in the restaurant in view: SuperAdmin everywhere, otherwise what the restaurant gave this person. */
export type Actor = Account & { role: TeamRole | null };

export function appOrigin(): string {
  const o = process.env['APP_ORIGIN'];
  if (!o) throw new Error('Configura APP_ORIGIN');
  return o;
}
/** Only our own pages may ask for changes. */
export function sameOrigin(request: Request = getRequest()) {
  const incoming = request.headers.get('origin');
  if (incoming && incoming !== appOrigin()) throw new Error('Solicitud no permitida');
}
export async function sessionActor(token: string = getCookie(COOKIE) ?? ''): Promise<Actor | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const hash = sha(token);
  // The Super Admin's session also ends when it goes 40 minutes without use (the panel warns before that).
  const [a] = await rows<Account & { seen: number | null }>(database(), `SELECT a.id,a.email,a.display_name,a.password_hash,a.session_version,a.is_superadmin,TIMESTAMPDIFF(SECOND,s.last_seen,UTC_TIMESTAMP()) AS seen FROM accounts a JOIN sessions s ON s.user_id=a.id
    WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND s.version=a.session_version AND a.blocked=0 AND (a.is_superadmin=0 OR s.last_seen IS NULL OR s.last_seen>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 40 MINUTE))`, [hash]);
  if (!a) return null;
  if (a.seen == null || Number(a.seen) > 120) void database().execute('UPDATE sessions SET last_seen=UTC_TIMESTAMP() WHERE token_hash=?', [hash]).catch(() => undefined);
  const { seen: _seen, ...rest } = a, acc = { ...rest, is_superadmin: !!a.is_superadmin };
  const ctx = requestCtx();
  if (ctx) ctx.actor = { id: acc.id, name: acc.display_name || acc.email, role: acc.is_superadmin ? 'superadmin' : '' };
  if (acc.is_superadmin) return { ...acc, role: 'superadmin' };
  if (!currentTenant()) return { ...acc, role: null };
  const [r] = await rows<{ role: TeamRole }>(database(), 'SELECT role FROM user_roles WHERE tenant_id={T} AND user_id=?', [a.id]);
  if (ctx?.actor) ctx.actor.role = r?.role ?? '';
  return { ...acc, role: r?.role ?? null };
}
export const noStore = () => setResponseHeader('Cache-Control', 'private, no-store');
export async function requireSession(): Promise<Actor> {
  noStore(); sameOrigin();
  const a = await sessionActor();
  if (!a) throw new Error('Inicia sesión de nuevo');
  return a;
}
/** SuperAdmin of the platform (MenuyApp team). */
export async function requireSuperadmin(): Promise<Actor> {
  const a = await requireSession();
  if (!a.is_superadmin) throw new Error('Solo el SuperAdmin puede hacer esto');
  return a;
}
const cookieOptions = () => ({ httpOnly: true, secure: appOrigin().startsWith('https:'), sameSite: 'lax' as const, path: '/' });
export async function issueSession(u: { id: string; session_version: number }) {
  const token = randomBytes(32).toString('hex'), db = database();
  await db.execute('DELETE FROM sessions WHERE expires_at<UTC_TIMESTAMP()');
  const o = origin();
  await db.execute(`INSERT INTO sessions(token_hash,user_id,version,expires_at,created_at,last_seen,ip,country,device) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${HOURS} HOUR),UTC_TIMESTAMP(),UTC_TIMESTAMP(),?,?,?)`,
    [sha(token), u.id, u.session_version, o.ip, o.country, [o.device, o.os, o.browser].filter(Boolean).join(' · ').slice(0, 100)]);
  setCookie(COOKIE, token, { ...cookieOptions(), maxAge: HOURS * 3600 });
}
export async function endSession() {
  await database().execute('DELETE FROM sessions WHERE token_hash=?', [sha(getCookie(COOKIE) ?? '')]);
  setCookie(COOKIE, '', { ...cookieOptions(), maxAge: 0 });
}
/** Signs the person out everywhere (new password, new role, removed). */
export async function invalidate(conn: Conn, id: string) {
  await conn.execute('UPDATE accounts SET session_version=session_version+1 WHERE id=?', [id]);
  await conn.execute('DELETE FROM sessions WHERE user_id=?', [id]);
}
export type AuditMore = { /** What it was done to: a dish, a person, a payment. */ ref?: string; changes?: Change[]; tenant?: number };
/** Who did what, from where and with which equipment. Never passwords or data of the restaurant's customers. */
export async function audit(action: string, detail = '', userId: string | null = null, conn: Conn = database(), more: AuditMore = {}) {
  try {
    const { packChanges, sealSoon } = await import('./audit.server');
    const o = origin(), ctx = requestCtx(), me = ctx?.actor && (!userId || ctx.actor.id === userId) ? ctx.actor : null, id = userId ?? me?.id ?? null;
    let who = me?.name ?? '', role = me?.role ?? '';
    if (id && !me) {
      const [a] = await rows<{ name: string; sa: number }>(conn, "SELECT COALESCE(NULLIF(display_name,''),email) AS name,is_superadmin AS sa FROM accounts WHERE id=?", [id]);
      who = a?.name ?? ''; role = a?.sa ? 'superadmin' : '';
      if (!role && currentTenant()) role = (await rows<{ role: string }>(conn, 'SELECT role FROM user_roles WHERE tenant_id={T} AND user_id=?', [id]))[0]?.role ?? '';
    }
    await conn.execute('INSERT INTO audit_log(at,tenant_ref,user_id,action,detail,who,role,ref,changes,op,ip,country,device,os,browser) VALUES (UTC_TIMESTAMP(3),?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [more.tenant ?? currentTenant()?.id ?? null, id, action, detail.slice(0, 500), who.slice(0, 80), role, (more.ref ?? '').slice(0, 120), packChanges(more.changes), ctx?.nonce ? sha(ctx.nonce).slice(0, 12) : '', o.ip, o.country, o.device, o.os, o.browser]);
    sealSoon();
  } catch { console.error('No se pudo escribir el registro de auditoría'); }
}
export type MyRestaurant = { slug: string; name: string; role: TeamRole };
export const myRestaurants = (userId: string) => rows<MyRestaurant>(database(), `/*all-tenants*/ SELECT t.slug,t.name,r.role FROM user_roles r JOIN tenants t ON t.id=r.tenant_id WHERE r.user_id=? AND t.status='active' ORDER BY t.name`, [userId]);
