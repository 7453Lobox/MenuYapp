import { getCookie } from '@tanstack/react-start/server';
import type { MyAccount, MyPlace, MySession } from './account.functions';
import { diff } from './audit';
import { normalizeBrand } from './brand';
import { database, rows } from './db.server';
import { must } from './rate.server';
import { normalizeService, today } from './service';
import { audit, COOKIE, endSession, invalidate, sha, type Actor } from './session.server';
import { forgetTenant, tenantById, withTenant } from './tenant.server';
import type { TeamRole } from './team-rules';

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null), day = (d: Date | string | null) => (d instanceof Date ? d.toISOString() : String(d ?? '')).slice(0, 10);
const parse = (v: string | null): unknown => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const mine = () => sha(getCookie(COOKIE) ?? '');

export async function readAccount(id: string): Promise<MyAccount> {
  const db = database();
  const [[a], ids, places, sessions] = await Promise.all([
    rows<{ email: string; name: string | null; phone: string; photo: string | null; created: Date | null; sa: number; pass: number }>(db, 'SELECT email,display_name AS name,phone,photo,created_at AS created,is_superadmin AS sa,(password_hash IS NOT NULL) AS pass FROM accounts WHERE id=?', [id]),
    rows<{ provider: string }>(db, 'SELECT DISTINCT provider FROM identities WHERE user_id=?', [id]),
    rows<{ slug: string; name: string; role: TeamRole; brand: string | null; service: string | null; plan: string | null; paid: Date | string | null; owners: number }>(db, `/*all-tenants*/ SELECT t.slug,t.name,r.role,s.plan,s.paid_until AS paid,(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='brand') AS brand,(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='service') AS service,
      (SELECT COUNT(*) FROM user_roles o WHERE o.tenant_id=t.id AND o.role='owner') AS owners FROM user_roles r JOIN tenants t ON t.id=r.tenant_id LEFT JOIN subscriptions s ON s.tenant_id=t.id WHERE r.user_id=? AND t.status='active' ORDER BY t.name`, [id]),
    rows<{ h: string; device: string; ip: string; country: string; since: Date | null; seen: Date | null }>(db, 'SELECT s.token_hash AS h,s.device,s.ip,s.country,s.created_at AS since,s.last_seen AS seen FROM sessions s JOIN accounts a ON a.id=s.user_id WHERE s.user_id=? AND s.version=a.session_version AND s.expires_at>UTC_TIMESTAMP() ORDER BY s.last_seen DESC LIMIT 30', [id]),
  ]);
  if (!a) throw new Error('Inicia sesión de nuevo');
  const me = mine();
  return {
    name: a.name ?? '', email: a.email, phone: a.phone, photo: a.photo ?? '', since: iso(a.created), superadmin: !!a.sa, hasPassword: !!a.pass, providers: ids.map((x) => x.provider),
    places: places.map((p): MyPlace => { const s = normalizeService(parse(p.service)); return { slug: p.slug, name: p.name, role: p.role, logo: normalizeBrand(parse(p.brand)).logo, plan: p.plan ?? 'pro', state: s.state, until: s.state === 'trial' ? s.trialEnds : day(p.paid), owners: Number(p.owners) }; }),
    sessions: sessions.map((s): MySession => ({ key: s.h.slice(0, 16), me: s.h === me, device: s.device, ip: s.ip, country: s.country, since: iso(s.since), seen: iso(s.seen) })),
  };
}
export async function saveProfile(a: Actor, d: { name: string; phone: string; photo: string }) {
  const db = database(), [old] = await rows<{ phone: string; photo: string | null }>(db, 'SELECT phone,photo FROM accounts WHERE id=?', [a.id]);
  await db.execute('UPDATE accounts SET display_name=?,phone=?,photo=? WHERE id=?', [d.name, d.phone, d.photo || null, a.id]);
  await audit('account.profile', '', a.id, db, { changes: diff({ n: a.display_name, p: old?.phone, f: old?.photo ?? '' }, { n: d.name, p: d.phone, f: d.photo }, { n: 'Nombre', p: 'Teléfono', f: 'Foto' }) });
}
async function check(a: Actor, password: string) {
  must(`account:${a.id}`, 8, 15 * 60_000);
  if (!a.password_hash) throw new Error('Entras con Google, Facebook o Apple y aún no tienes contraseña. Créala con «¿Olvidaste tu contraseña?» y vuelve a intentarlo.');
  if (!(await (await import('bcryptjs')).compare(password, a.password_hash))) throw new Error('La contraseña no es correcta');
}
export async function changeEmail(a: Actor, email: string, password: string) {
  await check(a, password);
  if (email === a.email) return;
  const db = database();
  try { await db.execute('UPDATE accounts SET email=?,email_verified_at=NULL WHERE id=?', [email, a.id]); }
  catch (e) { if (e && typeof e === 'object' && 'code' in e && e.code === 'ER_DUP_ENTRY') throw new Error('No se puede usar ese correo'); throw e; }
  // Links to recover the password sent to the old address stop working, and so do the other devices.
  await db.execute('DELETE FROM password_resets WHERE user_id=?', [a.id]); await db.execute('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', [a.id, mine()]);
  // Google, Facebook or Apple belonged to the old address, and so did the invitations sent to it.
  await db.execute('DELETE FROM identities WHERE user_id=?', [a.id]); await db.execute('/*all-tenants*/ DELETE FROM team_invites WHERE user_id=?', [a.id]);
  await audit('account.email', '', a.id, db, { changes: diff({ e: a.email }, { e: email }, { e: 'Correo' }) });
}
/** One session, or every other one when there is no key. */
export async function dropSession(a: Actor, key: string | null) {
  const db = database();
  if (key) await db.execute('DELETE FROM sessions WHERE user_id=? AND token_hash LIKE ?', [a.id, `${key}%`]);
  else await db.execute('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', [a.id, mine()]);
  await audit('session.close', '', a.id, db, { ref: key ? 'Una sesión propia' : 'Las demás sesiones propias' });
}
/** The person loses access and their data is erased. A restaurant left without an owner is closed, not deleted: MenuYApp can restore it. */
export async function closeAccount(a: Actor, password: string) {
  if (a.is_superadmin) throw new Error('La cuenta de Súper Admin no se puede cerrar desde aquí');
  await check(a, password);
  const { inTransaction } = await import('./create.server'), closed: string[] = [];
  await inTransaction(async (conn) => {
    const alone = await rows<{ id: number; slug: string }>(conn, "/*all-tenants*/ SELECT t.id,t.slug FROM user_roles r JOIN tenants t ON t.id=r.tenant_id WHERE r.user_id=? AND r.role='owner' AND (SELECT COUNT(*) FROM user_roles o WHERE o.tenant_id=t.id AND o.role='owner')=1 FOR UPDATE", [a.id]);
    for (const x of alone) {
      const t = await tenantById(x.id); if (!t) continue;
      await withTenant(t, async () => {
        const [s] = await rows<{ value: string }>(conn, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='service' FOR UPDATE"), next = { ...normalizeService(parse(s?.value ?? null)), state: 'closed', since: today() };
        await conn.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'service',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(next)]);
        await audit('service', 'El dueño cerró su cuenta', a.id, conn);
      });
      closed.push(x.slug);
    }
    await audit('account.close', '', a.id, conn, { ref: a.id.slice(0, 8) });
    await conn.execute('/*all-tenants*/ DELETE FROM user_roles WHERE user_id=?', [a.id]); await conn.execute('/*all-tenants*/ DELETE FROM team_invites WHERE user_id=?', [a.id]); await conn.execute('DELETE FROM identities WHERE user_id=?', [a.id]); await conn.execute('DELETE FROM password_resets WHERE user_id=?', [a.id]);
    await conn.execute("UPDATE accounts SET email=?,display_name='Cuenta cerrada',phone='',photo=NULL,password_hash=NULL,totp=NULL,totp_next=NULL,totp_codes=NULL,blocked=1 WHERE id=?", [`cerrada-${a.id}@cuenta.invalid`, a.id]);
    await invalidate(conn, a.id);
  });
  const { publish } = await import('./realtime.server');
  for (const slug of closed) { forgetTenant(slug); const t = await (await import('./tenant.server')).findTenant(slug); if (t) withTenant(t, () => publish({ type: 'menu' })); }
  await endSession();
}
