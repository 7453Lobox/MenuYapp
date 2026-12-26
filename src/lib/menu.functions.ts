import { createServerFn } from '@tanstack/react-start';
import type { SiteMode } from './billing';
import { publicMenu, type Category } from './menu';

export type PublicPos = { tips: boolean; tipOptions: number[]; /** Names offered in the cart; empty = the usual ones of the country. */ pay: string[]; /** The module is on: the customer sees where to pay after ordering. */ payData: boolean };
export type PublicBranch = { id: string; name: string; address: string; whatsapp: string };
export type PublicMenu = { menu: Category[]; siteMode: SiteMode; pos: PublicPos; branches: PublicBranch[]; ai: boolean };

/** Public: the menu on sale, the site mode, tip options and branches. */
export const getMenuRows = createServerFn({ method: 'GET' }).handler(async (): Promise<PublicMenu> => {
  const { memo } = await import('./memo.server');
  const { tenantId } = await import('./tenant.server');
  return memo(`${tenantId()}:menu`, 2000, readPublic);
});
async function readPublic(): Promise<PublicMenu> {
  const { database, rows } = await import('./db.server');
  const { readMenu } = await import('./menu.server');
  const { effectiveMode } = await import('./service');
  const { readService } = await import('./site.server');
  const { getModules, publicPos } = await import('./pos.server');
  const db = database();
  const [menu, [s], service, pos, branches, modules] = await Promise.all([
    readMenu(db), rows<{ plan: string; site_mode: string | null; }>(db, 'SELECT plan,site_mode FROM subscriptions WHERE tenant_id={T}'), readService(db), publicPos(),
    rows<PublicBranch>(db, 'SELECT id,name,address,whatsapp FROM branches WHERE tenant_id={T} AND active=1 ORDER BY sort,name'),
    getModules(db),
  ]);
  const list = publicMenu(menu);
  const { tenant } = await import('./tenant.server');
  return {
    // 3D models belong to the 3D/AR add-on: without it they are kept, but not served.
    menu: modules.ar ? list : list.map((c) => ({ ...c, items: c.items.map(({ model: _m, ...i }) => i) })),
    siteMode: s ? effectiveMode(service, s.plan, s.site_mode) : 'full', pos, branches: s?.plan === 'multi' ? branches : [],
    ai: !!process.env['ANTHROPIC_API_KEY'] && !tenant().demo,
  };
}
