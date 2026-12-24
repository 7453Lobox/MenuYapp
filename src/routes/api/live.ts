import { createFileRoute } from '@tanstack/react-router';

/** Live notices (Server-Sent Events). Public pages hear menu changes; staff screens need a session with a role here. */
export const Route = createFileRoute('/api/live')({ server: { handlers: { GET: async ({ request }) => {
  const { clientIp, currentTenant } = await import('@/lib/tenant.server');
  const { COOKIE, sessionActor } = await import('@/lib/session.server');
  const { hit } = await import('@/lib/rate.server');
  const { join, liveCount, MAX_CLIENTS } = await import('@/lib/realtime.server');
  const { database, rows } = await import('@/lib/db.server');
  const t = currentTenant(), q = new URL(request.url).searchParams;
  if (!t) return new Response('not found', { status: 404 });
  if (!hit(`live:${clientIp()}`, 600, 60_000) || liveCount() >= MAX_CLIENTS) return new Response('busy', { status: 503, headers: { 'retry-after': '10' } });
  const staff = q.get('staff') === '1';
  const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(request.headers.get('cookie') ?? '')?.[1] ?? '';
  const allowed = async () => !!(await sessionActor(token))?.role;
  if (staff && !(await allowed())) return new Response('forbidden', { status: 403 });
  let order: string | null = null;
  const o = q.get('order');
  if (o && /^[0-9a-f-]{36}$/i.test(o)) order = (await rows<{ id: string }>(database(), 'SELECT id FROM orders WHERE tenant_id={T} AND client_token=?', [o]))[0]?.id ?? null;

  const enc = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(ctl) {
      const send = (text: string) => {
        // A phone that stopped reading does not get an endless queue.
        if ((ctl.desiredSize ?? 0) < -200) { stop(); return; }
        ctl.enqueue(enc.encode(text));
      };
      const leave = join(t.id, { staff, order, send });
      let beats = 0;
      const beat = setInterval(() => {
        try { send(': ok\n\n'); } catch { stop(); return; }
        // Someone removed from the team, or whose session ended, stops hearing about orders.
        if (staff && ++beats % 4 === 0) allowed().then((ok) => { if (!ok) stop(); }).catch(() => {});
      }, 20_000);
      stop = () => { clearInterval(beat); leave(); stop = () => {}; try { ctl.close(); } catch { /* closed */ } };
      request.signal.addEventListener('abort', () => stop(), { once: true });
      send('retry: 3000\n\n: hola\n\n');
    },
    cancel() { stop(); },
  });
  return new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no', connection: 'keep-alive' } });
} } } });
