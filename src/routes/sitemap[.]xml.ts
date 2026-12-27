import { createFileRoute } from '@tanstack/react-router';
/** Pages of the sales site in their six languages, and the public restaurants. */
export const Route = createFileRoute('/sitemap.xml')({ server: { handlers: { GET: async () => {
  const { origin } = await import('@/lib/seo');
  const { SALES_PAGES } = await import('@/lib/sales-seo');
  const { LANGS } = await import('@/i18n/langs');
  const { localPath } = await import('@/i18n/path');
  const { memo } = await import('@/lib/memo.server');
  const { MODULE_SLUGS, NICHE_SLUGS } = await import('@/components/sales/Shell');
  const xml = await memo('sales:sitemap', 600_000, async () => {
    const { database, rows } = await import('@/lib/db.server');
    const list = await rows<{ slug: string }>(database(), '/*all-tenants*/ SELECT slug FROM tenants WHERE is_demo=0 AND is_test=0 ORDER BY id LIMIT 5000').catch(() => []);
    const base = origin(), pages = [...SALES_PAGES, ...MODULE_SLUGS.map((k) => `/caracteristicas/${k}`), ...NICHE_SLUGS.map((k) => `/para/${k}`)];
    const alt = (p: string) => LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${base}${localPath(l, p)}"/>`).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${pages.flatMap((p) => LANGS.map((l) => `<url><loc>${base}${localPath(l, p)}</loc>${alt(p)}</url>`)).join('')}${list.map((r) => `<url><loc>${base}/r/${r.slug}</loc></url><url><loc>${base}/r/${r.slug}/carta</loc></url>`).join('')}</urlset>`;
  });
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
} } } });
