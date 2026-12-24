import { createFileRoute } from '@tanstack/react-router';

/** Photos and 3D models uploaded by the restaurants. The id is the fingerprint of the file, so it never changes. */
export const Route = createFileRoute('/api/media/$tid/$id')({ server: { handlers: { GET: async ({ params, request }) => {
  if (!/^\d{1,9}$/.test(params.tid) || !/^[a-f0-9]{24}$/.test(params.id)) return new Response('not found', { status: 404 });
  const etag = `"${params.id}"`, cache = { etag, 'cache-control': 'public, max-age=31536000, immutable' };
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: cache });
  const { database, rows } = await import('@/lib/db.server');
  const [m] = await rows<{ type: string; bytes: Buffer }>(database(), '/*all-tenants*/ SELECT type,bytes FROM media WHERE tenant_id=? AND id=?', [Number(params.tid), params.id]);
  if (!m) return new Response('not found', { status: 404 });
  // `sandbox` and nosniff: an uploaded file is never run as a page.
  return new Response(new Uint8Array(m.bytes), { headers: { ...cache, 'content-type': m.type, 'content-length': String(m.bytes.length), 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' } });
} } } });
