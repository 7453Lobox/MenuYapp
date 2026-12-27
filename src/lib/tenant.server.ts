import { AsyncLocalStorage } from 'node:async_hooks';
import { slugFromPath, SLUG, TENANT_HEADER } from './tenant';

export type Tenant = { id: number; slug: string; name: string; country: string; currency: string; lang: string; template: string; status: string; demo: boolean; /** Sample restaurant of Super Admin → «Datos de prueba». */ test?: boolean };
type Ctx = { tenant: Tenant | null; ip: string; nonce: string; actor?: { id: string; name: string; role: string }; scope?: import('./scope.server').Scope };
// One store even if the bundler splits this module in two.
const g = globalThis as { __myTenant?: AsyncLocalStorage<Ctx> };
const store = (g.__myTenant ??= new AsyncLocalStorage<Ctx>());

export const currentTenant = () => store.getStore()?.tenant ?? null;
export const requestCtx = () => store.getStore();
export const tenant = (): Tenant => { const t = currentTenant(); if (!t) throw new Error('No se encontró el restaurante'); return t; };
export const tenantId = () => tenant().id;
export const clientIp = () => store.getStore()?.ip ?? '';
export const cspNonce = () => store.getStore()?.nonce ?? '';
export const withRequest = <T>(ctx: Ctx, fn: () => T): T => store.run(ctx, fn);
/** Runs `fn` for one restaurant (webhooks, onboarding, SuperAdmin). */
export const withTenant = <T>(t: Tenant | null, fn: () => T): T => store.run({ ip: clientIp(), nonce: cspNonce(), tenant: t, ...(store.getStore()?.actor ? { actor: store.getStore()!.actor! } : {}) }, fn);

const cache = new Map<string, { at: number; t: Tenant | null }>();
const TTL = 10_000;
export const forgetTenant = (slug: string) => { cache.delete(slug); };
const SELECT = 'SELECT id,slug,name,country,currency,lang,template,status,is_demo AS demo,is_test AS test FROM tenants';
const norm = (t: Tenant): Tenant => ({ ...t, id: Number(t.id), demo: !!t.demo, test: !!t.test });
export async function findTenant(slug: string): Promise<Tenant | null> {
  if (!SLUG.test(slug)) return null;
  const hit = cache.get(slug);
  if (hit && Date.now() - hit.at < TTL) return hit.t;
  const { database, rows } = await import('./db.server');
  const [r] = await rows<Tenant>(database(), `${SELECT} WHERE slug=?`, [slug]);
  const t = r ? norm(r) : null;
  if (cache.size > 5000) cache.clear();
  cache.set(slug, { at: Date.now(), t });
  return t;
}
export async function tenantById(id: number): Promise<Tenant | null> {
  const { database, rows } = await import('./db.server');
  const [r] = await rows<Tenant>(database(), `${SELECT} WHERE id=?`, [id]);
  return r ? norm(r) : null;
}
/**
 * The restaurant a request talks about: the page address, `?r=` in our image addresses, or the header the browser adds
 * to server calls. It only says WHICH restaurant; whether the person may see its panel is always checked with their session.
 */
export function slugOf(request: Request): string | null {
  const u = new URL(request.url);
  return slugFromPath(u.pathname) ?? (u.pathname.startsWith('/api/') ? u.searchParams.get('r') : request.headers.get(TENANT_HEADER));
}
