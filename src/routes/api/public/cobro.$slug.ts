import { createFileRoute } from '@tanstack/react-router';
import { eventSchema, signatureText } from '@/lib/wompi';

/** Notices of the Wompi account of ONE restaurant: a diner paid an order. */
export const Route = createFileRoute('/api/public/cobro/$slug')({ server: { handlers: { POST: async ({ request, params }) => {
  const { findTenant, withTenant, clientIp } = await import('@/lib/tenant.server'), { hit } = await import('@/lib/rate.server');
  if (!hit(`cobro:${clientIp()}`, 240, 60_000)) return new Response('slow down', { status: 429 });
  const t = await findTenant(params.slug);
  if (!t) return new Response('not found', { status: 404 });
  if (Number(request.headers.get('content-length') ?? 0) > 65536) return new Response('too large', { status: 413 });
  const text = await request.text();
  if (text.length > 65536) return new Response('too large', { status: 413 });
  let raw: unknown; try { raw = JSON.parse(text); } catch { return new Response('invalid event', { status: 400 }); }
  const parsed = eventSchema.safeParse(raw);
  if (!parsed.success) return new Response('invalid event', { status: 400 });
  return withTenant(t, async () => {
    const { readWompiKeys, markPaid } = await import('@/lib/diner-pay.server'), { createHash, timingSafeEqual } = await import('node:crypto');
    const keys = await readWompiKeys();
    if (!keys) return new Response('not configured', { status: 503 });
    const value = signatureText(parsed.data, keys.events), tx = parsed.data.data.transaction;
    if (!value || !timingSafeEqual(createHash('sha256').update(value).digest(), Buffer.from(parsed.data.signature.checksum, 'hex'))) return new Response('bad signature', { status: 401 });
    if (tx.status !== 'APPROVED') return new Response('ok');
    // The reference is not always signed: it is read again from Wompi, so a real event cannot be reused for another order.
    try {
      const base = keys.pub.startsWith('pub_test_') ? 'https://sandbox.wompi.co/v1' : 'https://production.wompi.co/v1';
      const r = await fetch(`${base}/transactions/${encodeURIComponent(tx.id)}`, { headers: { Authorization: `Bearer ${keys.pub}` }, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) return new Response('verification unavailable', { status: 503 });
      const v = eventSchema.shape.data.shape.transaction.safeParse((await r.json() as { data?: unknown }).data);
      if (!v.success) return new Response('verification unavailable', { status: 503 });
      if (v.data.id !== tx.id || v.data.status !== 'APPROVED' || v.data.currency !== 'COP') return new Response('transaction mismatch', { status: 400 });
      const out = await markPaid(v.data.reference, v.data.amount_in_cents, v.data.id);
      return new Response(out, { status: out === 'mismatch' ? 400 : 200 });
    } catch { return new Response('verification unavailable', { status: 503 }); }
  });
} } } });
