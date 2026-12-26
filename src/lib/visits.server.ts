/** Counts visits and who is here now, without cookies. The internet address is erased after 30 days (VISIT_IP_DAYS). */
import { createHmac, randomBytes } from 'node:crypto';
import { getCookie, getRequest } from '@tanstack/react-start/server';
import { database, rows } from './db.server';
import { isBot } from './device';
import { cityOf, countryOf, deviceOf } from './origin.server';
import { hit } from './rate.server';
import { clientIp, findTenant, withTenant } from './tenant.server';
import { countryFromZone, placeOf, sourceOf, type Ping, type VisitKind } from './visits';

export type Here = { at: number; since: number; kind: VisitKind; tenant: number | null; slug: string; name: string; country: string; city: string; path: string; device: string; form: string; browser: string; source: string; visitor: string; who: string; role: string; ip: string };
// One store even if the bundler splits this module in two.
const g = globalThis as { __myHere?: { here: Map<string, Here>; open: Map<string, { id: number; at: number; saved: number }> } };
const { here, open } = (g.__myHere ??= { here: new Map(), open: new Map() });
/** Said in the privacy policy: change both together. */
export const VISIT_IP_DAYS = 30;
const ALIVE = 65_000, GAP = 30 * 60_000;

let salt = { day: '', value: '' };
/** Changes every day and the old one is overwritten: yesterday's visitors can no longer be recognised. */
async function daySalt(): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  if (salt.day === day) return salt.value;
  const db = database(), next = `${day}:${randomBytes(24).toString('hex')}`;
  await db.execute("INSERT INTO platform_settings(`key`,value) VALUES ('visit_salt',?) ON DUPLICATE KEY UPDATE value=IF(value LIKE ?,value,VALUES(value))", [next, `${day}:%`]);
  const [r] = await rows<{ value: string }>(db, "SELECT value FROM platform_settings WHERE `key`='visit_salt'");
  salt = { day, value: r!.value };
  void db.execute("UPDATE visits SET ip='' WHERE ip<>'' AND at<DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)", [VISIT_IP_DAYS]).catch(() => undefined);
  void db.execute('DELETE FROM visits WHERE at<DATE_SUB(UTC_TIMESTAMP(), INTERVAL 13 MONTH)').catch(() => undefined);
  return salt.value;
}
const sweep = (now: number) => { for (const [k, v] of here) if (now - v.at > ALIVE) here.delete(k); if (open.size > 20_000) for (const [k, v] of open) if (now - v.at > GAP) open.delete(k); };
export function hereNow(): Here[] { sweep(Date.now()); return [...here.values()]; }

export async function ping(d: Ping): Promise<void> {
  const h = getRequest().headers, ua = (h.get('user-agent') ?? '').slice(0, 500), ip = clientIp(), now = Date.now();
  if (d.bye) { here.delete(d.id); return; }
  if (isBot(ua)) return;
  const place = placeOf(d.path);
  if (!place) { here.delete(d.id); return; }
  const t = place.slug ? await findTenant(place.slug) : null;
  if (place.slug && !t) return;
  let kind = place.kind, who = '', role = '';
  if (kind === 'panel') {
    // Only a real session counts as a restaurant at work; ours entering as support does not.
    const { sessionActor } = await import('./session.server');
    const a = await withTenant(t, () => sessionActor(getCookie('my_session') ?? ''));
    if (!a?.role || a.is_superadmin) { here.delete(d.id); return; }
    who = a.display_name || a.email; role = a.role;
  } else if (t?.demo) kind = 'demo';
  const dev = deviceOf(h, { ...(d.model ? { model: d.model } : {}), ...(d.screen ? { screen: d.screen } : {}), touch: !!d.touch });
  const visitor = createHmac('sha256', await daySalt()).update(`${ip}|${ua}|${d.screen ?? ''}`).digest('hex').slice(0, 16);
  const country = countryOf(h) || countryFromZone(d.tz), city = cityOf(h), old = here.get(d.id);
  const source = sourceOf(d.ref, new URL(process.env['APP_ORIGIN'] ?? 'http://localhost').hostname, dev.browser, d.utm);
  if (here.size > 50_000) sweep(now);
  here.set(d.id, { at: now, since: old?.since ?? now, kind, tenant: t?.id ?? null, slug: t?.slug ?? '', name: t?.name ?? '', country, city, path: place.path, device: dev.device, form: dev.form, browser: dev.browser, source, visitor, who, role, ip });
  // One visit = the same person in the same place without half an hour of silence.
  const key = `${visitor}:${kind}:${t?.id ?? 0}`, v = open.get(key), moved = !old || old.path !== place.path, db = database();
  if (v && now - v.at < GAP) {
    v.at = now;
    if (moved || now - v.saved > 120_000) { v.saved = now; await db.execute('UPDATE visits SET last_at=UTC_TIMESTAMP(3),pages=LEAST(pages+?,60000) WHERE id=?', [moved ? 1 : 0, v.id]); }
    return;
  }
  if (!hit(`visit:${ip}`, 120, 60 * 60_000)) return;
  // Reserved before waiting, so two tabs at once are one visit.
  const slot = { id: 0, at: now, saved: now }; open.set(key, slot);
  const [r] = await db.execute('INSERT INTO visits(at,last_at,tenant_ref,kind,visitor,path,country,city,form,device,os,browser,screen,lang,source,ip) VALUES (UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [t?.id ?? null, kind, visitor, place.path, country, city, dev.form, dev.device, dev.os, dev.browser, (d.screen ?? '').slice(0, 12), (d.lang ?? '').slice(0, 2).toLowerCase(), source, ip.slice(0, 45)]) as unknown as [{ insertId: number }];
  slot.id = Number(r.insertId);
}
