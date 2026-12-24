/** Accounts and sessions. An account is a person; `user_roles` says what that person may do in each restaurant. */
import { getCookie, getRequest, setCookie, setResponseHeader } from '@tanstack/react-start/server';
import { createHash, randomBytes } from 'node:crypto';
import { database, rows } from './db.server';
import { currentTenant } from './tenant.server';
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
  const [a] = await rows<Account>(database(), `SELECT a.id,a.email,a.display_name,a.password_hash,a.session_version,a.is_superadmin FROM accounts a JOIN sessions s ON s.user_id=a.id
    WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND s.version=a.session_version`, [sha(token)]);
  if (!a) return null;
  const acc = { ...a, is_superadmin: !!a.is_superadmin };
  if (acc.is_superadmin) return { ...acc, role: 'superadmin' };
  if (!currentTenant()) return { ...acc, role: null };
  const [r] = await rows<{ role: TeamRole }>(database(), 'SELECT role FROM user_roles WHERE tenant_id={T} AND user_id=?', [a.id]);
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
  await db.execute(`INSERT INTO sessions(token_hash,user_id,version,expires_at) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${HOURS} HOUR))`, [sha(token), u.id, u.session_version]);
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
/** Who did what: sign-ins, team, prices, payments and SuperAdmin changes. Never passwords or customer data. */
export async function audit(action: string, detail = '', userId: string | null = null, conn: Conn = database()) {
  try { await conn.execute('INSERT INTO audit_log(tenant_ref,user_id,action,detail) VALUES (?,?,?,?)', [currentTenant()?.id ?? null, userId, action, detail.slice(0, 500)]); }
  catch { console.error('No se pudo escribir el registro de auditoría'); }
}
export type MyRestaurant = { slug: string; name: string; role: TeamRole };
export const myRestaurants = (userId: string) => rows<MyRestaurant>(database(), `/*all-tenants*/ SELECT t.slug,t.name,r.role FROM user_roles r JOIN tenants t ON t.id=r.tenant_id WHERE r.user_id=? AND t.status='active' ORDER BY t.name`, [userId]);
