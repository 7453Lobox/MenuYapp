import { createFileRoute } from '@tanstack/react-router';
import { pingSchema } from '@/lib/visits';

const done = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
/** Anonymous count of visits (see visits.server). It never answers with an error: a visit must not notice it. */
export const Route = createFileRoute('/api/ping')({ server: { handlers: { POST: async ({ request }) => {
  try {
    const { hit } = await import('@/lib/rate.server');
    const { clientIp } = await import('@/lib/tenant.server');
    const { sameOrigin } = await import('@/lib/session.server');
    sameOrigin(request);
    if (Number(request.headers.get('content-length') ?? 0) > 2000 || !hit(`ping:${clientIp()}`, 600, 60_000)) return done();
    if (request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') return done();
    const d = pingSchema.safeParse(JSON.parse((await request.text()).slice(0, 2000)));
    if (d.success) await (await import('@/lib/visits.server')).ping(d.data);
  } catch { /* nothing to do */ }
  return done();
} } } });
