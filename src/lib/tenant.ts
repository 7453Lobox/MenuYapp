/** Which restaurant an address belongs to. Shared by the browser and the server. */
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
export const TENANT_HEADER = 'x-menuyapp-r';
/** Names that would be confused with parts of the product. */
export const RESERVED = new Set(['admin', 'api', 'app', 'www', 'superadmin', 'panel', 'mi-cuenta', 'menuyapp', 'soporte', 'ayuda', 'login', 'ingresar', 'crear', 'pagos', 'legal', 'demo', 'null', 'undefined']);
/** /r/<restaurant> is its page, /panel/<restaurant> its panel and /superadmin/<restaurant> its file in Super Admin. */
export const slugFromPath = (path: string): string | null => {
  const m = path.match(/^\/(?:r|panel|superadmin)\/([^/?#]+)/);
  return m && SLUG.test(m[1]!) ? m[1]! : null;
};
export const slugify = (name: string) =>
  name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
/** Slug of the page open in this browser tab. */
export const currentSlug = () => (typeof window === 'undefined' ? null : slugFromPath(window.location.pathname));
/** Browser storage is shared by every restaurant of the platform, so each key carries the restaurant. */
export const lsKey = (key: string) => `my:${currentSlug() ?? 'app'}:${key}`;
