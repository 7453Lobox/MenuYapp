import { randomUUID } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import { inPlan, normalizeDesign, type Design, type Plan, type Saved } from '@/templates/design';
import { database, rows } from './db.server';
import { country } from './country';
import { tenant } from './tenant.server';
import { wallClock, zoneTime } from './zone';

export type Version = { id: string; at: string; by: string; d: Design };
/** Everything the editor keeps besides the published design. */
export type Box = { draft: Design | null; saved: Saved[]; versions: Version[]; plans: Plan[] };
export const MAX_SAVED = 12, MAX_VERSIONS = 10, MAX_PLANS = 10;
type Conn = Parameters<typeof rows>[0];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export function normalizeBox(v: unknown): Box {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, list = (k: string) => (Array.isArray(o[k]) ? o[k] : []) as Record<string, unknown>[];
  const saved = list('saved').flatMap((x) => { const d = normalizeDesign(x?.['d']); return d && x['id'] ? [{ id: str(x['id'], 36), name: str(x['name'], 40) || 'Mi diseño', d }] : []; }).slice(0, MAX_SAVED);
  return {
    draft: normalizeDesign(o['draft']), saved,
    versions: list('versions').flatMap((x) => { const d = normalizeDesign(x?.['d']); return d && x['id'] ? [{ id: str(x['id'], 36), at: str(x['at'], 30), by: str(x['by'], 60), d }] : []; }).slice(0, MAX_VERSIONS),
    plans: list('plans').flatMap((x): Plan[] => {
      if (!saved.some((s) => s.id === x?.['saved']) || !TIME.test(str(x['from'], 5)) || !TIME.test(str(x['to'], 5))) return [];
      const day = (k: string) => (DAY.test(str(x[k], 10)) ? str(x[k], 10) : '');
      return [{ id: str(x['id'], 36) || randomUUID(), saved: str(x['saved'], 36), on: x['on'] !== false, days: (Array.isArray(x['days']) ? x['days'] : []).filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 6), from: str(x['from'], 5), to: str(x['to'], 5), start: day('start'), end: day('end') }];
    }).slice(0, MAX_PLANS),
  };
}
const parse = (v: string | null | undefined): unknown => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
export async function readDesign(conn: Conn = database(), lock = false): Promise<{ live: Design | null; box: Box }> {
  const list = await rows<{ key: string; value: string | null }>(conn, `SELECT \`key\`,value FROM site_settings WHERE tenant_id={T} AND \`key\` IN ('design','designs')${lock ? ' FOR UPDATE' : ''}`);
  const at = (k: string) => parse(list.find((x) => x.key === k)?.value);
  return { live: normalizeDesign(at('design')), box: normalizeBox(at('designs')) };
}
const put = (conn: PoolConnection, key: string, v: unknown) => conn.execute('INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)', [key, JSON.stringify(v)]);
export const putLive = (conn: PoolConnection, d: Design) => put(conn, 'design', d);
export const putBox = (conn: PoolConnection, b: Box) => put(conn, 'designs', b);

/** The published design, or the scheduled one whose moment it is, and when that changes next. The first plan of the list wins. */
export function pickDesign(live: Design | null, box: Box, at: Date, tz: string): { design: Design | null; until: string | null; plan: string | null } {
  if (!box.plans.some((p) => p.on)) return { design: live, until: null, plan: null };
  const find = (d: Date) => { const w = wallClock(d, tz); return box.plans.find((p) => inPlan(p, w.day, w.weekday, w.time)); };
  const now = find(at), today = wallClock(at, tz).day, tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  // Every moment something could start or end, from today to tomorrow night.
  const edges = [today, tomorrow].flatMap((day) => ['00:00', ...box.plans.flatMap((p) => [p.from, p.to])].map((t) => zoneTime(day, Number(t.slice(0, 2)), Number(t.slice(3)), tz).getTime())).filter((t) => t > at.getTime()).sort((a, b) => a - b);
  const next = edges.find((t) => find(new Date(t + 1000))?.id !== now?.id) ?? edges.at(-1);
  return { design: now ? box.saved.find((s) => s.id === now.saved)?.d ?? live : live, until: next ? new Date(next).toISOString() : null, plan: now?.id ?? null };
}
export async function designNow() { const { live, box } = await readDesign(); return pickDesign(live, box, new Date(), country(tenant().country).tz); }
