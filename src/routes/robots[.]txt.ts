import { createFileRoute } from '@tanstack/react-router';
/** Public pages are open to search engines and assistants; panels, orders and data are not. */
export const Route = createFileRoute('/robots.txt')({ server: { handlers: { GET: async () => {
  const { origin } = await import('@/lib/seo');
  return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /_serverFn/\nDisallow: /superadmin\nDisallow: /ingresar\nDisallow: /reset-password\nDisallow: /demo/\nDisallow: /r/*/admin\nDisallow: /panel\nDisallow: /mi-cuenta\n\nSitemap: ${origin()}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
} } } });
