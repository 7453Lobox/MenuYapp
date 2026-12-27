/** What the platform's Super Admin sees. Every query looks at all restaurants on purpose; the role is checked in control.ts. */
import { ACTIONS, ALERTS, actionInfo, actionsOf, type Change } from './audit';
import { compare, normalizeBaseline } from './baseline';
import { DEFAULT_PRICING, MODULE_KEYS, MODULE_NAME, type ModuleKey } from './billing';
import type { Filter, GrowthRow, LogRow, SessionRow, UserRow, VisitRow } from './control';
import { database, rows } from './db.server';
import { normalizeService } from './service';
import { audit, COOKIE, invalidate, sha } from './session.server';
import type { Actor } from './session.server';
import { countryName, KIND_NAME } from './visits';
import { hereNow } from './visits.server';
import { dayIn, zoneTime } from './zone';

type Val = string | number;
const sqlDate = (d: Date) => d.toISOString().slice(0, 23).replace('T', ' ');
export const iso = (d: Date | string) => (d instanceof Date ? d : new Date(`${String(d).replace(' ', 'T')}Z`)).toISOString();
const isoOr = (d: Date | string | null) => (d ? iso(d) : null);
export const parse = (v: string | null): unknown => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
export const plus = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export function range(f: Pick<Filter, 'days' | 'from' | 'to' | 'tz'>) {
  let tz = f.tz; try { new Intl.DateTimeFormat('es', { timeZone: tz }); } catch { tz = 'America/Bogota'; }
  const today = dayIn(new Date(), tz), own = !f.days;
  let to = own ? f.to ?? today : today, from = own ? f.from ?? plus(to, -6) : plus(today, 1 - f.days);
  if (from > to) [from, to] = [to, from];
  if (Date.parse(to) - Date.parse(from) > 400 * 86_400_000) from = plus(to, -400);
  const a = zoneTime(from, 0, 0, tz), b = zoneTime(plus(to, 1), 0, 0, tz);
  return { tz, from, to, a: sqlDate(a), b: sqlDate(b), before: sqlDate(new Date(2 * a.getTime() - b.getTime())), offset: Math.round((zoneTime(to, 12, 0, 'UTC').getTime() - zoneTime(to, 12, 0, tz).getTime()) / 60_000) };
}
const days = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to && out.length < 401; d = plus(d, 1)) out.push(d); return out; };

/* ---------------- now ---------------- */
export function live() {
  const list = hereNow(), panels = new Map<string, { slug: string; name: string; country: string; people: { who: string; role: string; device: string; since: number; ip: string }[] }>();
  for (const h of list) if (h.kind === 'panel') { const p = panels.get(h.slug) ?? { slug: h.slug, name: h.name, country: h.country, people: [] }; if (!p.people.some((x) => x.who === h.who && x.device === h.device)) p.people.push({ who: h.who, role: h.role, device: h.device, since: h.since, ip: h.ip }); if (!p.country) p.country = h.country; panels.set(h.slug, p); }
  // The same person with two tabs open counts once.
  const seen = new Set<string>(), people = list.filter((h) => h.kind !== 'panel').sort((a, b) => b.at - a.at).filter((h) => { const k = `${h.visitor}:${h.kind}:${h.tenant}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { at: Date.now(), restaurants: [...panels.values()].sort((a, b) => a.name.localeCompare(b.name)), people: people.slice(0, 500).map(({ kind, slug, name, country, city, path, device, form, browser, source, since, ip }) => ({ kind, slug, name, country, city, path, device, form, browser, source, since, ip })) , total: people.length };
}

/* ---------------- visits ---------------- */
function visitWhere(f: Filter, a: string, b: string, team = false) {
  const w = ['v.at>=? AND v.at<?', team ? "v.kind='panel'" : f.kind ? 'v.kind=?' : "v.kind<>'panel'"], v: Val[] = [a, b];
  if (!team && f.kind) v.push(f.kind);
  if (f.country) { w.push('v.country=?'); v.push(f.country === '--' ? '' : f.country); }
  if (f.slug) { w.push('t.slug=?'); v.push(f.slug); }
  if (f.text) { w.push("CONCAT_WS(' ',v.device,v.os,v.browser,v.source,v.city,v.path,v.ip,COALESCE(t.name,'')) LIKE ?"); v.push(like(f.text)); }
  return { from: `FROM visits v LEFT JOIN tenants t ON t.id=v.tenant_ref WHERE ${w.join(' AND ')}`, v };
}
const like = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;
export async function traffic(f: Filter) {
  const db = database(), r = range(f), { from, v } = visitWhere(f, r.a, r.b), old = visitWhere(f, r.before, r.a), all = visitWhere({ ...f, country: '' }, r.a, r.b);
  const top = (col: string, n = 8) => rows<{ name: string; n: number }>(db, `/*all-tenants*/ SELECT ${col} AS name,COUNT(*) AS n ${from} GROUP BY 1 ORDER BY n DESC LIMIT ${n}`, v);
  const [[sum], [prev], byCountry, byDay, source, device, browser, form, screen, page, place, byHour] = await Promise.all([
    rows<{ visits: number; people: number; pages: number; secs: number; one: number }>(db, `/*all-tenants*/ SELECT COUNT(*) AS visits,COUNT(DISTINCT v.visitor) AS people,COALESCE(SUM(v.pages),0) AS pages,COALESCE(AVG(TIMESTAMPDIFF(SECOND,v.at,v.last_at)),0) AS secs,COALESCE(SUM(v.pages=1),0) AS one ${from}`, v),
    rows<{ visits: number; people: number }>(db, `/*all-tenants*/ SELECT COUNT(*) AS visits,COUNT(DISTINCT v.visitor) AS people ${old.from}`, old.v),
    rows<{ code: string; n: number }>(db, `/*all-tenants*/ SELECT v.country AS code,COUNT(*) AS n ${all.from} GROUP BY 1 ORDER BY n DESC`, all.v),
    rows<{ day: string; kind: string; n: number }>(db, `/*all-tenants*/ SELECT DATE_FORMAT(DATE_ADD(v.at, INTERVAL ${r.offset} MINUTE),'%Y-%m-%d') AS day,v.kind,COUNT(*) AS n ${from} GROUP BY 1,2`, v),
    top('v.source'), top("CONCAT(v.device,IF(v.os='','',CONCAT(' · ',v.os)))", 15), top('v.browser'), top('v.form'), top('v.screen', 10), top('v.path', 10),
    rows<{ slug: string; name: string; n: number }>(db, `/*all-tenants*/ SELECT t.slug,IF(t.is_demo,CONCAT(t.name,' (demo)'),t.name) AS name,COUNT(*) AS n ${from} AND t.id IS NOT NULL GROUP BY 1,2 ORDER BY n DESC LIMIT 10`, v),
    rows<{ h: number; n: number }>(db, `/*all-tenants*/ SELECT HOUR(DATE_ADD(v.at, INTERVAL ${r.offset} MINUTE)) AS h,COUNT(*) AS n ${from} GROUP BY h`, v),
  ]);
  const num = <T extends { n: number }>(l: T[]) => l.map((x) => ({ ...x, n: Number(x.n) }));
  return {
    range: { from: r.from, to: r.to }, visits: Number(sum!.visits), people: Number(sum!.people), pages: Number(sum!.pages), seconds: Math.round(Number(sum!.secs)), bounce: Number(sum!.visits) ? Math.round((Number(sum!.one) / Number(sum!.visits)) * 100) : 0,
    prev: { visits: Number(prev!.visits), people: Number(prev!.people) }, countries: num(byCountry),
    days: days(r.from, r.to).map((d) => ({ day: d, web: Number(byDay.find((x) => x.day === d && x.kind === 'web')?.n ?? 0), menu: Number(byDay.find((x) => x.day === d && x.kind === 'menu')?.n ?? 0), demo: Number(byDay.find((x) => x.day === d && x.kind === 'demo')?.n ?? 0) })),
    hours: Array.from({ length: 24 }, (_, h) => Number(byHour.find((x) => Number(x.h) === h)?.n ?? 0)),
    sources: num(source), devices: num(device), browsers: num(browser), forms: num(form), screens: num(screen), pages10: num(page), places: num(place),
  };
}
const PAGE = 50;
const VISIT = 'SELECT v.id,v.at,TIMESTAMPDIFF(SECOND,v.at,v.last_at) AS secs,v.kind,COALESCE(t.name,\'\') AS restaurant,COALESCE(t.slug,\'\') AS slug,v.path,v.pages,v.country,v.city,v.form,v.device,v.os,v.browser,v.screen,v.lang,v.source,v.ip';
const visitRow = ({ secs, ...x }: Omit<VisitRow, 'at' | 'minutes'> & { at: Date; secs: number }): VisitRow => ({ ...x, id: Number(x.id), at: iso(x.at), minutes: Math.round(Number(secs) / 6) / 10, pages: Number(x.pages) });
export async function visits(f: Filter) {
  const db = database(), r = range(f), { from, v } = visitWhere(f, r.a, r.b);
  const [[n], list] = await Promise.all([rows<{ n: number }>(db, `/*all-tenants*/ SELECT COUNT(*) AS n ${from}`, v), rows<Parameters<typeof visitRow>[0]>(db, `/*all-tenants*/ ${VISIT} ${from} ORDER BY v.id DESC LIMIT ${PAGE} OFFSET ${f.page * PAGE}`, v)]);
  return { total: Number(n!.n), size: PAGE, list: list.map(visitRow) };
}

/* ---------------- log ---------------- */
function logWhere(f: Filter, a: string, b: string) {
  const w = ['l.at>=? AND l.at<?'], v: Val[] = [a, b];
  const only = (list: string[]) => { if (!list.length) { w.push('1=0'); return; } w.push(`l.action IN (${list.map(() => '?').join(',')})`); v.push(...list); };
  if (f.user) { w.push('l.user_id=?'); v.push(f.user); }
  if (f.event) only([f.event]); else if (f.module) only(actionsOf(f.module));
  if (f.alerts) only(ALERTS);
  if (f.op) { w.push('l.op=?'); v.push(f.op); }
  if (f.country) { w.push('l.country=?'); v.push(f.country === '--' ? '' : f.country); }
  if (f.slug) { w.push('t.slug=?'); v.push(f.slug); }
  if (f.text) {
    const n = f.text.toLowerCase(), named = Object.keys(ACTIONS).filter((k) => `${ACTIONS[k]!.label} ${ACTIONS[k]!.text}`.toLowerCase().includes(n));
    w.push(`(CONCAT_WS(' ',l.who,l.detail,l.ref,l.ip,l.device,l.os,l.browser,l.changes,COALESCE(t.name,'')) LIKE ?${named.length ? ` OR l.action IN (${named.map(() => '?').join(',')})` : ''})`);
    v.push(like(f.text), ...named);
  }
  return { from: `FROM audit_log l LEFT JOIN tenants t ON t.id=l.tenant_ref LEFT JOIN accounts a ON a.id=l.user_id WHERE ${w.join(' AND ')}`, v };
}
type RawLog = Omit<LogRow, 'at' | 'changes'> & { at: Date; changes: string | null };
const LOG = "SELECT l.id,l.at,COALESCE(NULLIF(l.who,''),NULLIF(a.display_name,''),a.email,'') AS who,l.user_id AS userId,l.role,COALESCE(t.name,'') AS restaurant,COALESCE(t.slug,'') AS slug,l.action,l.detail,l.ref,l.changes,l.op,IF(l.op='',1,(SELECT COUNT(*) FROM audit_log y WHERE y.op=l.op)) AS together,l.ip,l.country,l.device,l.os,l.browser,l.seal_no AS seal,COALESCE(l.hash,'') AS hash";
const logRow = (x: RawLog): LogRow => ({ ...x, id: Number(x.id), at: iso(x.at), together: Number(x.together), seal: x.seal == null ? null : Number(x.seal), hash: x.hash.slice(0, 16), changes: (parse(x.changes) as Change[] | null) ?? [] });
export async function log(f: Filter) {
  const db = database(), r = range(f), { from, v } = logWhere(f, r.a, r.b), t = range({ days: 1, tz: f.tz }), week = range({ days: 7, tz: f.tz });
  const mark = (l: string[]) => l.map(() => '?').join(','), edits = Object.keys(ACTIONS).filter((k) => ['add', 'edit', 'del'].includes(ACTIONS[k]!.tone)), fails = ['login.fail', 'login.code', 'login.denied'], blocks = ['login.block', 'account.block'];
  const [[n], list, [c], [al], people] = await Promise.all([
    rows<{ n: number }>(db, `/*all-tenants*/ SELECT COUNT(*) AS n ${from}`, v), rows<RawLog>(db, `/*all-tenants*/ ${LOG} ${from} ORDER BY l.id DESC LIMIT ${PAGE} OFFSET ${f.page * PAGE}`, v),
    rows<Record<'edits' | 'users' | 'fails' | 'blocks', number>>(db, `SELECT COALESCE(SUM(action IN (${mark(edits)})),0) AS edits,COUNT(DISTINCT user_id) AS users,COALESCE(SUM(action IN (${mark(fails)})),0) AS fails,COALESCE(SUM(action IN (${mark(blocks)})),0) AS blocks FROM audit_log WHERE at>=? AND at<?`, [...edits, ...fails, ...blocks, t.a, t.b]),
    rows<{ n: number }>(db, `SELECT COUNT(*) AS n FROM audit_log WHERE at>=? AND at<? AND action IN (${mark(ALERTS)})`, [week.a, week.b, ...ALERTS]),
    rows<{ id: string; name: string }>(db, "SELECT DISTINCT a.id,COALESCE(NULLIF(a.display_name,''),a.email) AS name FROM audit_log l JOIN accounts a ON a.id=l.user_id WHERE l.at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 400 DAY) ORDER BY name LIMIT 500"),
  ]);
  return { total: Number(n!.n), size: PAGE, list: list.map(logRow), cards: { edits: Number(c!.edits), users: Number(c!.users), fails: Number(c!.fails), blocks: Number(c!.blocks), alerts: Number(al!.n) }, people };
}
/** Activity of the restaurants' teams by country, for the map. */
export async function team(f: Filter) {
  const db = database(), r = range(f), all = logWhere({ ...f, country: '' }, r.a, r.b), one = logWhere(f, r.a, r.b), use = visitWhere({ ...f, text: '' }, r.a, r.b, true);
  const top = (col: string) => rows<{ name: string; n: number }>(db, `/*all-tenants*/ SELECT ${col} AS name,COUNT(*) AS n ${one.from} GROUP BY 1 ORDER BY n DESC LIMIT 10`, one.v);
  const [byCountry, byDay, action, device, place, [total], used] = await Promise.all([
    rows<{ code: string; n: number }>(db, `/*all-tenants*/ SELECT l.country AS code,COUNT(*) AS n ${all.from} GROUP BY 1 ORDER BY n DESC`, all.v),
    rows<{ day: string; n: number }>(db, `/*all-tenants*/ SELECT DATE_FORMAT(DATE_ADD(l.at, INTERVAL ${r.offset} MINUTE),'%Y-%m-%d') AS day,COUNT(*) AS n ${one.from} GROUP BY day`, one.v),
    top('l.action'), top("CONCAT(l.device,IF(l.os='','',CONCAT(' · ',l.os)))"),
    rows<{ slug: string; name: string; n: number }>(db, `/*all-tenants*/ SELECT t.slug,IF(t.is_demo,CONCAT(t.name,' (demo)'),t.name) AS name,COUNT(*) AS n ${one.from} AND t.id IS NOT NULL GROUP BY 1,2 ORDER BY n DESC LIMIT 10`, one.v),
    rows<{ n: number; users: number }>(db, `/*all-tenants*/ SELECT COUNT(*) AS n,COUNT(DISTINCT l.user_id) AS users ${one.from}`, one.v),
    rows<{ name: string; n: number }>(db, `/*all-tenants*/ SELECT CONCAT(v.device,IF(v.os='','',CONCAT(' · ',v.os))) AS name,COUNT(*) AS n ${use.from} GROUP BY 1 ORDER BY n DESC LIMIT 10`, use.v),
  ]);
  const num = <T extends { n: number }>(l: T[]) => l.map((x) => ({ ...x, n: Number(x.n) }));
  return { range: { from: r.from, to: r.to }, total: Number(total!.n), users: Number(total!.users), countries: num(byCountry), days: days(r.from, r.to).map((d) => ({ day: d, n: Number(byDay.find((x) => x.day === d)?.n ?? 0) })), actions: num(action).map((x) => ({ ...x, name: actionInfo(x.name).text })), devices: num(used.length ? used : device), places: num(place) };
}
export async function verifyLog() {
  const r = await (await import('./audit.server')).verify();
  await audit('log.verify', r.ok ? `Íntegra · ${r.total} registros` : `Alterada en el registro ${r.broken ?? 'final'}`);
  return r;
}
export async function exportCsv(what: 'log' | 'visits', f: Filter): Promise<string> {
  const db = database(), r = range(f);
  // A cell that starts like a formula would run when the file is opened in Excel.
  const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const when = (s: string) => new Date(s).toLocaleString('sv-SE', { timeZone: r.tz });
  let head: string[], body: unknown[][];
  if (what === 'log') {
    const { from, v } = logWhere(f, r.a, r.b), list = (await rows<RawLog>(db, `/*all-tenants*/ ${LOG} ${from} ORDER BY l.id DESC LIMIT 20000`, v)).map(logRow);
    head = ['Fecha', 'Persona', 'Rol', 'Restaurante', 'Módulo', 'Evento', 'Qué pasó', 'Sobre', 'Detalle', 'Cambios', 'IP', 'País', 'Equipo', 'Sistema', 'Navegador', 'Registro', 'Huella'];
    body = list.map((x) => { const i = actionInfo(x.action); return [when(x.at), x.who, x.role, x.restaurant, i.module, i.label, i.text, x.ref, x.detail, x.changes.map((c) => `${c.field}: ${c.from} → ${c.to}`).join(' | '), x.ip, countryName(x.country), x.device, x.os, x.browser, x.seal ?? '', x.hash]; });
  } else {
    const { from, v } = visitWhere(f, r.a, r.b), list = (await rows<Parameters<typeof visitRow>[0]>(db, `/*all-tenants*/ ${VISIT} ${from} ORDER BY v.id DESC LIMIT 20000`, v)).map(visitRow);
    head = ['Fecha', 'Dónde', 'Restaurante', 'Página de entrada', 'Páginas', 'Minutos', 'País', 'Ciudad', 'Tipo', 'Equipo', 'Sistema', 'Navegador', 'Pantalla', 'Idioma', 'Llegó desde', 'IP'];
    body = list.map((x) => [when(x.at), KIND_NAME[x.kind], x.restaurant, x.path, x.pages, x.minutes, countryName(x.country), x.city, x.form, x.device, x.os, x.browser, x.screen, x.lang, x.source, x.ip]);
  }
  await audit('log.export', `${what === 'log' ? 'Cambios' : 'Visitas'} · ${body.length} filas`);
  return `\uFEFF${[head, ...body].map((l) => l.map(cell).join(';')).join('\r\n')}`;
}

/* ---------------- dashboard ---------------- */
export async function dashboard(tz: string) {
  const db = database(), r = range({ days: 30, tz }), OK = "o.is_demo=0 AND o.status<>'cancelled'";
  type Raw = { slug: string; name: string; country: string; currency: string; created: Date; orders30: number; sales30: number; first: number; firstSales: number; visits30: number; baseline: string | null; service: string | null };
  const [list, daily, prev, signups, leads, sales, live30] = await Promise.all([
    rows<Raw>(db, `/*all-tenants*/ SELECT t.slug,t.name,t.country,t.currency,t.created_at AS created,COALESCE(x.o30,0) AS orders30,COALESCE(x.s30,0) AS sales30,COALESCE(x.of,0) AS first,COALESCE(x.sf,0) AS firstSales,(SELECT COUNT(*) FROM visits v WHERE v.tenant_ref=t.id AND v.kind='menu' AND v.at>=?) AS visits30,
      (SELECT value FROM site_settings s WHERE s.tenant_id=t.id AND s.\`key\`='baseline') AS baseline,(SELECT value FROM site_settings s WHERE s.tenant_id=t.id AND s.\`key\`='service') AS service
      FROM tenants t LEFT JOIN (SELECT o.tenant_id,SUM(o.created_at>=?) AS o30,SUM(IF(o.created_at>=?,o.total,0)) AS s30,SUM(o.created_at<DATE_ADD(t2.created_at, INTERVAL 30 DAY)) AS of,SUM(IF(o.created_at<DATE_ADD(t2.created_at, INTERVAL 30 DAY),o.total,0)) AS sf FROM orders o JOIN tenants t2 ON t2.id=o.tenant_id WHERE ${OK} GROUP BY o.tenant_id) x ON x.tenant_id=t.id
      WHERE t.is_demo=0 AND t.status='active' ORDER BY orders30 DESC,t.created_at DESC LIMIT 500`, [r.a, r.a, r.a]),
    rows<{ day: string; n: number }>(db, `/*all-tenants*/ SELECT DATE_FORMAT(DATE_ADD(o.created_at, INTERVAL ${r.offset} MINUTE),'%Y-%m-%d') AS day,COUNT(*) AS n FROM orders o JOIN tenants t ON t.id=o.tenant_id WHERE t.is_demo=0 AND ${OK} AND o.created_at>=? GROUP BY day`, [r.a]),
    rows<{ n: number }>(db, `/*all-tenants*/ SELECT COUNT(*) AS n FROM orders o JOIN tenants t ON t.id=o.tenant_id WHERE t.is_demo=0 AND ${OK} AND o.created_at>=? AND o.created_at<?`, [r.before, r.a]),
    rows<{ m: string; n: number }>(db, "SELECT DATE_FORMAT(created_at,'%Y-%m') AS m,COUNT(*) AS n FROM tenants WHERE is_demo=0 AND created_at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 12 MONTH) GROUP BY m"),
    rows<{ status: string; n: number }>(db, 'SELECT status,COUNT(*) AS n FROM leads WHERE created_at>=? GROUP BY status', [r.a]),
    rows<{ currency: string; day: string; n: number; orders: number }>(db, `/*all-tenants*/ SELECT t.currency,DATE_FORMAT(DATE_ADD(o.created_at, INTERVAL ${r.offset} MINUTE),'%Y-%m-%d') AS day,SUM(o.total) AS n,COUNT(*) AS orders FROM orders o JOIN tenants t ON t.id=o.tenant_id WHERE t.is_demo=0 AND ${OK} AND o.created_at>=? GROUP BY t.currency,day`, [r.a]),
    rows<{ n: number }>(db, "SELECT COUNT(DISTINCT visitor,DATE(at)) AS n FROM visits WHERE kind='web' AND at>=?", [r.a]),
  ]);
  const now = Date.now();
  const growth: GrowthRow[] = list.map((x) => {
    const d = Math.floor((now - new Date(iso(x.created)).getTime()) / 86_400_000), b = normalizeBaseline(parse(x.baseline));
    return { slug: x.slug, name: x.name, country: x.country, currency: x.currency, since: iso(x.created), days: d, visits30: Number(x.visits30), baseline: b, compare: compare(b, { days: d, orders30: Number(x.orders30), sales30: Number(x.sales30), first: Number(x.first), firstSales: Number(x.firstSales), firstDays: Math.min(30, d) }) };
  });
  const states = list.map((x) => normalizeService(parse(x.service)).state), count = (s: string) => states.filter((x) => x === s).length;
  const months = Array.from({ length: 12 }, (_, i) => { const m = new Date(); m.setUTCDate(1); m.setUTCMonth(m.getUTCMonth() - 11 + i); return m.toISOString().slice(0, 7); });
  const pays = await rows<{ m: string; n: number }>(db, "/*all-tenants*/ SELECT DATE_FORMAT(paid_at,'%Y-%m') AS m,SUM(amount-refunded) AS n FROM payments WHERE status='paid' AND method<>'promocion' AND paid_at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 12 MONTH) GROUP BY m");
  return {
    growth, states: { trial: count('trial'), active: count('active'), suspended: count('suspended') + count('closed') }, orders30: daily.reduce((s, x) => s + Number(x.n), 0), ordersPrev: Number(prev[0]?.n ?? 0),
    days: days(r.from, r.to).map((d) => ({ day: d, n: Number(daily.find((x) => x.day === d)?.n ?? 0) })), sales: [...new Set(sales.map((x) => x.currency))].map((currency) => { const own = sales.filter((x) => x.currency === currency), sum = (k: 'n' | 'orders') => own.reduce((s, x) => s + Number(x[k]), 0); return { currency, n: sum('n'), orders: sum('orders'), days: days(r.from, r.to).map((d) => Number(own.find((x) => x.day === d)?.n ?? 0)) }; }).sort((a, b) => b.orders - a.orders),
    months: months.map((m) => ({ m, signups: Number(signups.find((x) => x.m === m)?.n ?? 0), paid: Number(pays.find((x) => x.m === m)?.n ?? 0) })),
    funnel: { visitors: Number(live30[0]?.n ?? 0), leads: leads.reduce((s, x) => s + Number(x.n), 0), signups: list.filter((x) => iso(x.created) >= iso(r.a)).length, active: count('active') },
  };
}
export async function setBaseline(d: { slug: string; orders: number; ticket: number; commission: number; how: string }) {
  const db = database(), { findTenant, withTenant } = await import('./tenant.server'), t = await findTenant(d.slug);
  if (!t) throw new Error('No se encontró el restaurante');
  await withTenant(t, async () => {
    const [old] = await rows<{ value: string }>(db, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='baseline'"), was = normalizeBaseline(parse(old?.value ?? null));
    const next = d.orders ? { orders: d.orders, ticket: d.ticket, commission: d.commission, how: d.how, at: new Date().toISOString().slice(0, 10) } : null;
    if (next) await db.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'baseline',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(next)]);
    else await db.execute("DELETE FROM site_settings WHERE tenant_id={T} AND `key`='baseline'");
    const { diff } = await import('./audit');
    await audit('baseline', '', null, db, { ref: t.name, changes: diff(was, next, { orders: 'Pedidos al mes', ticket: 'Ticket promedio', commission: 'Comisión %', how: 'Cómo recibía pedidos', at: 'Fecha del dato' }) });
  });
}

/* ---------------- people and security ---------------- */
export async function users(): Promise<UserRow[]> {
  const db = database();
  const [list, places] = await Promise.all([
    rows<Omit<UserRow, 'places' | 'lastSignIn' | 'createdAt' | 'temp'> & { lastSignIn: Date | null; temp: Date | null }>(db, "SELECT a.id,COALESCE(a.display_name,'') AS name,a.email,a.is_superadmin AS superadmin,a.blocked,(a.totp IS NOT NULL) AS twoStep,IF(a.temp_until>UTC_TIMESTAMP(),a.temp_until,NULL) AS temp,a.last_sign_in AS lastSignIn,(SELECT COUNT(*) FROM sessions s WHERE s.user_id=a.id AND s.expires_at>UTC_TIMESTAMP()) AS sessions FROM accounts a ORDER BY a.last_sign_in DESC LIMIT 3000"),
    rows<{ user_id: string; slug: string; name: string; role: string }>(db, '/*all-tenants*/ SELECT r.user_id,t.slug,t.name,r.role FROM user_roles r JOIN tenants t ON t.id=r.tenant_id ORDER BY t.name'),
  ]);
  const by = new Map<string, UserRow['places']>();
  for (const { user_id, ...p } of places) by.set(user_id, [...(by.get(user_id) ?? []), p]);
  return list.map((u) => ({ ...u, superadmin: !!u.superadmin, blocked: !!u.blocked, twoStep: !!u.twoStep, sessions: Number(u.sessions), lastSignIn: isoOr(u.lastSignIn), temp: isoOr(u.temp), createdAt: null, places: by.get(u.id) ?? [] }));
}
async function person(id: string) {
  const [u] = await rows<{ id: string; email: string; name: string | null; sa: number }>(database(), 'SELECT id,email,display_name AS name,is_superadmin AS sa FROM accounts WHERE id=?', [id]);
  if (!u) throw new Error('No se encontró la cuenta');
  return u;
}
export async function block(me: string, id: string, on: boolean) {
  const u = await person(id), db = database();
  if (u.id === me || u.sa) throw new Error('La cuenta de Super Admin no se puede bloquear');
  await db.execute('UPDATE accounts SET blocked=? WHERE id=?', [on, id]);
  if (on) await invalidate(db, id);
  await audit(on ? 'account.block' : 'account.unblock', '', null, db, { ref: u.name || u.email });
}
/** For someone who cannot recover their own. It is shown once, works for a day, and signing in with it asks for a new one before anything else. */
export async function tempPassword(me: Actor, id: string, mine: string) {
  const { must } = await import('./rate.server'), { TEMP_HOURS } = await import('./control'), { randomInt } = await import('node:crypto');
  await samePassword(me, mine); must(`temp:${me.id}`, 30, 60 * 60_000);
  const u = await person(id), db = database();
  if (u.id === me.id || u.sa) throw new Error('Tu propia contraseña se cambia en «Mi cuenta»');
  // Without letters or numbers that look alike when read aloud.
  const pick = (s: string, n: number) => Array.from({ length: n }, () => s[randomInt(s.length)]).join('');
  const key = `${pick('ABCDEFGHJKMNPQRSTUVWXYZ', 1)}${pick('abcdefghjkmnpqrstuvwxyz', 4)}-${pick('23456789', 4)}-${pick('abcdefghjkmnpqrstuvwxyz', 4)}`, hash = await (await import('bcryptjs')).hash(key, 12), conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(`UPDATE accounts SET password_hash=?,temp_until=DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${TEMP_HOURS} HOUR) WHERE id=?`, [hash, id]);
    await invalidate(conn, id); await conn.execute('DELETE FROM password_resets WHERE user_id=?', [id]);
    await audit('account.temp', `Sirve ${TEMP_HOURS} horas`, null, conn, { ref: u.name || u.email });
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  (await import('./rate.server')).clearHits(`login:${u.email}`);
  return { key, name: u.name || '', email: u.email };
}
export async function signOut(id: string) {
  const u = await person(id), db = database();
  await invalidate(db, id); await audit('session.close', 'Todas sus sesiones', null, db, { ref: u.name || u.email });
}
export async function security(me: string) {
  const { getCookie } = await import('@tanstack/react-start/server'), db = database(), mine = sha(getCookie(COOKIE) ?? '');
  const [[a], list, [f], blocked] = await Promise.all([
    rows<{ totp: string | null }>(db, 'SELECT totp FROM accounts WHERE id=?', [me]),
    rows<{ h: string; name: string; sa: number; since: Date | null; seen: Date | null; device: string; ip: string; country: string }>(db, "SELECT s.token_hash AS h,COALESCE(NULLIF(a.display_name,''),a.email) AS name,a.is_superadmin AS sa,s.created_at AS since,s.last_seen AS seen,s.device,s.ip,s.country FROM sessions s JOIN accounts a ON a.id=s.user_id WHERE s.expires_at>UTC_TIMESTAMP() ORDER BY a.is_superadmin DESC,s.last_seen DESC LIMIT 200"),
    rows<{ fails: number; blocks: number }>(db, "SELECT COALESCE(SUM(action IN ('login.fail','login.code','login.denied')),0) AS fails,COALESCE(SUM(action='login.block'),0) AS blocks FROM audit_log WHERE at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)"),
    rows<{ ip: string; country: string; n: number; last: Date }>(db, "SELECT ip,MAX(country) AS country,COUNT(*) AS n,MAX(at) AS last FROM audit_log WHERE action IN ('login.fail','login.code','login.block','login.denied') AND ip<>'' AND at>DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY) GROUP BY ip ORDER BY n DESC LIMIT 15"),
  ]);
  const { secretKeyReady } = await import('./einvoice.server');
  return {
    twoStep: !!a?.totp, canTwoStep: secretKeyReady(), fails: Number(f!.fails), blocks: Number(f!.blocks), attempts: blocked.map((x) => ({ ...x, n: Number(x.n), last: iso(x.last) })),
    sessions: list.map((s): SessionRow => ({ key: s.h.slice(0, 16), me: s.h === mine, name: s.name, superadmin: !!s.sa, since: isoOr(s.since), seen: isoOr(s.seen), device: s.device, ip: s.ip, country: s.country })),
  };
}
export async function closeSession(key: string) {
  const db = database(), [s] = await rows<{ h: string; name: string }>(db, "SELECT s.token_hash AS h,COALESCE(NULLIF(a.display_name,''),a.email) AS name FROM sessions s JOIN accounts a ON a.id=s.user_id WHERE s.token_hash LIKE ?", [`${key}%`]);
  if (!s) return;
  await db.execute('DELETE FROM sessions WHERE token_hash=?', [s.h]); await audit('session.close', '', null, db, { ref: s.name });
}
export async function samePassword(a: Actor, password: string) {
  const { must } = await import('./rate.server'); must(`2fa:${a.id}`, 10, 15 * 60_000);
  if (!a.password_hash || !(await (await import('bcryptjs')).compare(password, a.password_hash))) throw new Error('La contraseña no es correcta');
}
export async function totpStart(a: Actor, password: string) {
  await samePassword(a, password);
  const m = await import('./totp.server'), secret = m.newSecret();
  await database().execute('UPDATE accounts SET totp_next=? WHERE id=?', [m.hide(secret), a.id]);
  return { secret, url: m.otpUrl(secret, a.email) };
}
export async function totpOn(a: Actor, code: string): Promise<string[]> {
  const { must } = await import('./rate.server'); must(`2fa:${a.id}`, 10, 15 * 60_000);
  const db = database(), [r] = await rows<{ n: string | null }>(db, 'SELECT totp_next AS n FROM accounts WHERE id=?', [a.id]), m = await import('./totp.server');
  if (!r?.n || !m.checkCode(a.id, r.n, code)) throw new Error('El código no es correcto. Escribe el que aparece ahora en tu celular.');
  const codes = m.newCodes();
  await db.execute('UPDATE accounts SET totp=totp_next,totp_next=NULL,totp_codes=? WHERE id=?', [JSON.stringify(codes.map(m.codeHash)), a.id]); await audit('2fa.on');
  return codes;
}
/** Nothing to check when the person has not turned the second step on. */
export async function secondStep(a: Actor, code: string) {
  const [r] = await rows<{ t: string | null; c: string | null }>(database(), 'SELECT totp AS t,totp_codes AS c FROM accounts WHERE id=?', [a.id]), m = await import('./totp.server');
  if (r?.t && !m.findBackup(r.c, code) && !m.checkCode(a.id, r.t, code)) throw new Error('El código no es correcto. Escribe el que aparece ahora en tu celular.');
}
export async function totpOff(a: Actor, password: string, code: string) {
  await samePassword(a, password);
  await secondStep(a, code);
  await database().execute('UPDATE accounts SET totp=NULL,totp_next=NULL,totp_codes=NULL WHERE id=?', [a.id]); await audit('2fa.off');
}

/* ---------------- money, modules and system ---------------- */
export async function payments() {
  const list = await rows<{ reference: string; no: number; concept: string; amount: number; method: string; status: string; created: Date; paid: Date | null; restaurant: string; slug: string; review: string; proof: string | null; test: number; refunded: number; note: string; reversed: Date | null; by: string; via: string; ref: string }>(database(), "/*all-tenants*/ SELECT p.reference,p.review,t.is_test AS test,p.refunded,p.reverse_note AS note,p.reversed_at AS reversed,p.refund_via AS via,p.refund_ref AS ref,COALESCE((SELECT COALESCE(NULLIF(a.display_name,''),a.email) FROM accounts a WHERE a.id=p.reversed_by),'') AS `by`,(SELECT DATE_FORMAT(x.created_at,'%Y%m%d%H%i%s') FROM payment_proofs x WHERE x.payment_id=p.id) AS proof,p.invoice_no AS no,p.concept,p.amount,p.method,p.status,p.created_at AS created,p.paid_at AS paid,t.name AS restaurant,t.slug FROM payments p JOIN tenants t ON t.id=p.tenant_id ORDER BY p.created_at DESC LIMIT 1000");
  return list.map((p) => ({ ...p, no: Number(p.no), amount: Number(p.amount), refunded: Number(p.refunded), test: !!p.test, created: iso(p.created), paid: isoOr(p.paid), reversed: isoOr(p.reversed) }));
}
export async function modules() {
  const list = await rows<{ slug: string; name: string; plan: string; modules: string | null; secret: number }>(database(), "/*all-tenants*/ SELECT t.slug,t.name,COALESCE(s.plan,'pro') AS plan,(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.`key`='modules') AS modules,EXISTS(SELECT 1 FROM site_settings x WHERE x.tenant_id=t.id AND x.`key`='einvoice_secret') AS secret FROM tenants t LEFT JOIN subscriptions s ON s.tenant_id=t.id WHERE t.is_demo=0 AND t.status='active' ORDER BY t.name LIMIT 2000");
  return list.map((x) => { const on = (parse(x.modules) ?? {}) as Partial<Record<ModuleKey, boolean>>; return { slug: x.slug, name: x.name, plan: x.plan, invoiceReady: !!x.secret, on: Object.fromEntries(MODULE_KEYS.map((k) => [k, !!on[k]])) as Record<ModuleKey, boolean> }; });
}
export async function setModule(slug: string, key: ModuleKey, on: boolean) {
  const { findTenant, withTenant } = await import('./tenant.server'), t = await findTenant(slug);
  if (!t) throw new Error('No se encontró el restaurante');
  await withTenant(t, async () => {
    const { getModules, setModules } = await import('./pos.server'), { diff } = await import('./audit'), was = await getModules();
    // The other till modules cannot work without Caja: they are turned on and off together.
    await setModules({ ...was, [key]: on, ...(on && !['caja', 'ar', 'pagos'].includes(key) ? { caja: true } : {}) });
    await audit('modules', '', null, undefined, { ref: t.name, changes: diff(was, await getModules(), MODULE_NAME) });
  });
}
const started = Date.now();
export async function system() {
  const db = database(), { aiUsage } = await import('./ai.server'), { ready } = await import('./social.server'), robot = await import('./robot.server'), env = (...k: string[]) => k.every((x) => !!process.env[x]);
  const [[size], tables, ai, [v]] = await Promise.all([
    rows<{ mb: number }>(db, 'SELECT ROUND(SUM(data_length+index_length)/1048576,1) AS mb FROM information_schema.tables WHERE table_schema=DATABASE()'),
    rows<{ name: string; n: number }>(db, "/*all-tenants*/ SELECT 'Restaurantes' AS name,COUNT(*) AS n FROM tenants UNION ALL SELECT 'Cuentas',COUNT(*) FROM accounts UNION ALL SELECT 'Platos',COUNT(*) FROM menu_items UNION ALL SELECT 'Pedidos',COUNT(*) FROM orders UNION ALL SELECT 'Fotos y modelos',COUNT(*) FROM media UNION ALL SELECT 'Visitas guardadas',COUNT(*) FROM visits UNION ALL SELECT 'Registros en la bitácora',COUNT(*) FROM audit_log"),
    aiUsage(), rows<{ v: string }>(db, 'SELECT VERSION() AS v'),
  ]);
  const mem = process.memoryUsage();
  return {
    version: process.env['APP_VERSION'] ?? '', since: new Date(started).toISOString(), node: process.version, database: v?.v ?? '', databaseMb: Number(size?.mb ?? 0), memoryMb: Math.round(mem.rss / 1048576), tables: tables.map((t) => ({ ...t, n: Number(t.n) })), ai,
    backup: parse((await rows<{ value: string }>(db, "SELECT value FROM platform_settings WHERE `key`='backup_last'"))[0]?.value ?? null) as import('./control').Backup | null,
    checks: [
      { name: 'Protección contra robots al entrar y registrarse', ok: !!robot.robotKey(), help: robot.robotWrong() ? 'las claves de Turnstile correctas (las que hay no lo son: empiezan por 0x4)' : 'TURNSTILE_SITE_KEY y TURNSTILE_SECRET_KEY' },
      { name: 'Correo para recuperar contraseñas', ok: env('SMTP_URL', 'SMTP_FROM'), help: 'SMTP_URL y SMTP_FROM' }, { name: 'Pagos con Wompi', ok: env('WOMPI_PUBLIC_KEY', 'WOMPI_PRIVATE_KEY', 'WOMPI_INTEGRITY_SECRET', 'WOMPI_EVENTS_SECRET'), help: 'Las cuatro claves WOMPI_' },
      { name: 'Entrar con Google', ok: ready('google'), help: 'GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET' }, { name: 'Entrar con Facebook', ok: ready('facebook'), help: 'FACEBOOK_CLIENT_ID y FACEBOOK_CLIENT_SECRET' }, { name: 'Entrar con Apple', ok: ready('apple'), help: 'Las cuatro claves APPLE_' },
      { name: 'Inteligencia artificial (leer cartas en foto o PDF)', ok: ai.on, help: 'ANTHROPIC_API_KEY' }, { name: 'Clave que cifra los datos delicados', ok: (process.env['FE_SECRET_KEY'] ?? '').length >= 32, help: 'FE_SECRET_KEY' }, { name: 'Conexión segura (https)', ok: (process.env['APP_ORIGIN'] ?? '').startsWith('https:'), help: 'APP_ORIGIN' },
    ],
    hidden: process.env['NOINDEX'] === '1', invoicing: DEFAULT_PRICING.modules.facturacion.soon ? MODULE_NAME.facturacion : '',
  };
}
