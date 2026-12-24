import { createFileRoute } from '@tanstack/react-router';
/** /demo/brasa → the live demo of that template. */
export const Route = createFileRoute('/demo/$plantilla')({ server: { handlers: { GET: async ({ params }) => {
  const { demoSlug } = await import('@/lib/create.server');
  return new Response(null, { status: 302, headers: { location: `/r/${await demoSlug(params.plantilla)}`, 'cache-control': 'no-store' } });
} } } });
