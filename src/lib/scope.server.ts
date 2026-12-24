import { getCookie } from '@tanstack/react-start/server';
import { SCOPE_COOKIE } from './mesas';
import type { TeamRole } from './team-rules';
import { requestCtx } from './tenant.server';

/**
 * Which branch the person works in. With two or more branches, each has its own till, kitchen, tables and alerts.
 * Someone assigned to a branch only reaches that one (checked here, not in the panel); the rest choose it in the panel.
 */
export type Scope = { id: string | null; many: boolean; fixed: boolean; list: { id: string; name: string }[] };
const NONE: Scope = { id: null, many: false, fixed: false, list: [] };
export const scope = (): Scope => requestCtx()?.scope ?? NONE;

export async function loadScope(user: string, role: TeamRole): Promise<Scope> {
  const { database, rows } = await import('./db.server');
  const list = await rows<{ id: string; name: string }>(database(), 'SELECT id,name FROM branches WHERE tenant_id={T} AND active=1 ORDER BY sort,name');
  let s: Scope = NONE;
  if (list.length > 1) {
    const [r] = await rows<{ branch_id: string | null }>(database(), 'SELECT branch_id FROM user_roles WHERE tenant_id={T} AND user_id=?', [user]);
    const asked = role === 'domiciliario' ? null : list.find((b) => b.id === getCookie(SCOPE_COOKIE))?.id ?? null;
    s = { id: r?.branch_id ?? asked, many: true, fixed: !!r?.branch_id, list };
  }
  const ctx = requestCtx();
  if (ctx) ctx.scope = s;
  return s;
}

/** SQL condition and its values for the rows of the branch (rows from before there were branches belong to all). */
export function inScope(column: string): { sql: string; values: string[] } {
  const { id } = scope();
  return id ? { sql: ` AND (${column}=? OR ${column} IS NULL)`, values: [id] } : { sql: '', values: [] };
}
/** The till and the tables belong to one branch, so it must be chosen. */
export const needsBranch = () => scope().many && !scope().id;
