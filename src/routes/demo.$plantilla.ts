import { createFileRoute } from '@tanstack/react-router';
/** /demo/brasa → the live demo of that template. */
export const Route = createFileRoute('/demo/$plantilla')({ server: { handlers: { GET: async ({ params, request }) => {
  const { demoSlug } = await import('@/lib/create.server');
  const { variant } = await import('@/templates/design'), v = variant(new URL(request.url).searchParams.get('ver'));
  return new Response(null, { status: 302, headers: { location: v && v.id !== v.tpl ? `/r/${await demoSlug(v.tpl)}/carta?ver=${v.id}` : `/r/${await demoSlug(params.plantilla)}`, 'cache-control': 'no-store' } });
} } } });
