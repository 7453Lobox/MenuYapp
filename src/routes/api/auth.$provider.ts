import { createFileRoute } from '@tanstack/react-router';
import { PROVIDERS, type Provider } from '@/lib/social';

const go = (to: string) => new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store' } });
async function handle(request: Request, name: string, form?: FormData) {
  const { begin, finish, ready, safeNext, SocialError } = await import('@/lib/social.server');
  const { hit } = await import('@/lib/rate.server');
  const { clientIp } = await import('@/lib/tenant.server');
  const p = PROVIDERS.find((x) => x === name) as Provider | undefined;
  if (!p || !ready(p)) return go('/ingresar');
  if (!hit(`oauth:${clientIp()}`, 40, 10 * 60_000)) return go('/ingresar?aviso=espera');
  const q = new URL(request.url).searchParams;
  if (form) for (const [k, v] of form) if (typeof v === 'string') q.set(k, v);
  if (!q.has('code') && !q.has('error')) return go(begin(p, safeNext(q.get('next'))));
  try { return go(await finish(p, q)); }
  catch (e) {
    if (!(e instanceof SocialError)) console.error('Fallo de ingreso social', p);
    return go(`/ingresar?aviso=${e instanceof SocialError ? e.message : 'fallo'}`);
  }
}
export const Route = createFileRoute('/api/auth/$provider')({ server: { handlers: {
  GET: ({ request, params }) => handle(request, params.provider),
  // Only Apple answers this way.
  POST: async ({ request, params }) => (params.provider === 'apple' ? handle(request, 'apple', await request.formData()) : new Response(null, { status: 405 })),
} } });
