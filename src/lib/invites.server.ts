/**
 * Joining a team with an address that already had an account. Anybody can open an account with somebody else's address,
 * so knowing its password is not enough: the person also needs the key the restaurant gave them, or an address proven
 * with Google, Facebook, Apple or the recovery email. Until then they have no role at all.
 */
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { PoolConnection } from 'mysql2/promise';
import { rows } from './db.server';
import type { TeamRole } from './team-rules';

export const INVITE_DAYS = 7;
export type Invite = { id: string; email: string; name: string; role: TeamRole; expired: number };

/** Gives the role, or leaves it waiting for the key. A new address gets its account with that key as first password. */
export async function addToTeam(conn: PoolConnection, d: { email: string; name: string; password: string; role: TeamRole; createdIn: number | null; lang?: string }): Promise<{ id: string; waiting: boolean }> {
  const [old] = await rows<{ id: string; sure: number }>(conn, 'SELECT id,(is_superadmin OR email_verified_at IS NOT NULL) AS sure FROM accounts WHERE email=? FOR UPDATE', [d.email]);
  const id = old?.id ?? randomUUID(), hash = !old || !Number(old.sure) ? await bcrypt.hash(d.password, 12) : '';
  if (!old) await conn.execute('INSERT INTO accounts(id,email,display_name,password_hash,created_in,lang) VALUES (?,?,?,?,?,?)', [id, d.email, d.name, hash, d.createdIn, d.lang ?? 'es']);
  if (!old || Number(old.sure)) { await conn.execute('INSERT INTO user_roles(tenant_id,user_id,role) VALUES ({T},?,?)', [id, d.role]); return { id, waiting: false }; }
  await conn.execute(`INSERT INTO team_invites(tenant_id,user_id,role,name,key_hash,expires_at) VALUES ({T},?,?,?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${INVITE_DAYS} DAY)) ON DUPLICATE KEY UPDATE role=VALUES(role),name=VALUES(name),key_hash=VALUES(key_hash),expires_at=VALUES(expires_at)`, [id, d.role, d.name, hash]);
  return { id, waiting: true };
}
export const listInvites = (conn: Parameters<typeof rows>[0]) => rows<Invite>(conn, 'SELECT a.id,a.email,i.name,i.role,i.expires_at<=UTC_TIMESTAMP() AS expired FROM team_invites i JOIN accounts a ON a.id=i.user_id WHERE i.tenant_id={T}');

/** What the sign-in has to ask. `renew`: another restaurant opened the account and may know its password. */
export async function pendingInvite(conn: Parameters<typeof rows>[0], user: string) {
  const [i] = await rows<{ role: TeamRole; key_hash: string; expired: number; renew: number }>(conn, 'SELECT i.role,i.key_hash,i.expires_at<=UTC_TIMESTAMP() AS expired,(a.created_in IS NOT NULL AND a.created_in<>i.tenant_id) AS renew FROM team_invites i JOIN accounts a ON a.id=i.user_id WHERE i.tenant_id={T} AND i.user_id=?', [user]);
  return i ? { role: i.role, hash: i.key_hash, expired: !!Number(i.expired), renew: !!Number(i.renew) } : null;
}
/** The key was right: the waiting role becomes real. The hash makes sure it is still the same invitation. */
export async function join(conn: PoolConnection, user: string, hash: string): Promise<boolean> {
  const [i] = await rows<{ role: TeamRole }>(conn, 'SELECT role FROM team_invites WHERE tenant_id={T} AND user_id=? AND key_hash=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE', [user, hash]);
  if (!i) return false;
  await conn.execute('INSERT IGNORE INTO user_roles(tenant_id,user_id,role) VALUES ({T},?,?)', [user, i.role]);
  await conn.execute('DELETE FROM team_invites WHERE tenant_id={T} AND user_id=?', [user]);
  return true;
}
/** The address has just been proven: whatever was waiting for this person opens, and nobody else keeps a way in. */
export async function proven(conn: PoolConnection, user: string) {
  const [a] = await rows<{ sure: number }>(conn, 'SELECT email_verified_at IS NOT NULL AS sure FROM accounts WHERE id=? FOR UPDATE', [user]);
  if (!a) return;
  if (!Number(a.sure)) await conn.execute('DELETE FROM identities WHERE user_id=?', [user]);
  await conn.execute('UPDATE accounts SET email_verified_at=COALESCE(email_verified_at,UTC_TIMESTAMP()) WHERE id=?', [user]);
  await conn.execute('/*all-tenants*/ INSERT IGNORE INTO user_roles(tenant_id,user_id,role) SELECT tenant_id,user_id,role FROM team_invites WHERE user_id=? AND expires_at>UTC_TIMESTAMP()', [user]);
  await conn.execute('/*all-tenants*/ DELETE FROM team_invites WHERE user_id=?', [user]);
}
