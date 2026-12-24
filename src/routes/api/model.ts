import { createFileRoute } from '@tanstack/react-router';

const MAX = 25 * 1024 * 1024;
const answer = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
/** 3D models (.glb for every phone, .usdz for iPhone). The content decides whether it is accepted. */
export const Route = createFileRoute('/api/model')({ server: { handlers: { POST: async ({ request }) => {
  const { sameOrigin, sessionActor } = await import('@/lib/session.server');
  const { currentTenant } = await import('@/lib/tenant.server');
  const { canEditMenu } = await import('@/lib/team-rules');
  const { hit } = await import('@/lib/rate.server');
  try { sameOrigin(request); } catch { return answer(403, { error: 'Solicitud no permitida' }); }
  if (!request.headers.get('origin')) return answer(403, { error: 'Solicitud no permitida' });
  const a = await sessionActor();
  if (!currentTenant() || !a || !canEditMenu(a.role)) return answer(403, { error: 'Sin permiso' });
  if (!hit(`model:${a.id}`, 30, 10 * 60_000)) return answer(429, { error: 'Espera unos minutos antes de subir otro modelo' });
  const { getModules } = await import('@/lib/pos.server');
  if (!(await getModules()).ar) return answer(403, { error: 'Activa el módulo de platos en 3D en Suscripción' });
  if (Number(request.headers.get('content-length') ?? 0) > MAX) return answer(413, { error: 'El modelo supera 25 MB' });
  const parts: Uint8Array[] = []; let size = 0;
  for (const reader = request.body?.getReader(); reader;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > MAX) { await reader.cancel(); return answer(413, { error: 'El modelo supera 25 MB' }); }
    parts.push(value);
  }
  const body = Buffer.concat(parts), kind = request.headers.get('x-model');
  const glb = body.subarray(0, 4).toString('latin1') === 'glTF' && body.length > 20 && body.readUInt32LE(4) === 2 && body.readUInt32LE(8) === body.length;
  // A .usdz is an uncompressed zip whose first file is the scene.
  const usdz = body.subarray(0, 4).toString('hex') === '504b0304' && body.length > 60 && body.readUInt16LE(8) === 0 && /\.usd[ac]?$/i.test(body.subarray(30, 30 + body.readUInt16LE(26)).toString('utf8'));
  if (kind === 'glb' ? !glb : !usdz) return answer(400, { error: kind === 'glb' ? 'No es un modelo .glb válido' : 'No es un modelo .usdz válido' });
  const { database } = await import('@/lib/db.server');
  const { storeMedia } = await import('@/lib/menu.server');
  try { return answer(200, { url: await storeMedia(database(), kind === 'glb' ? 'model/gltf-binary' : 'model/vnd.usdz+zip', body) }); }
  catch (e) { return answer(400, { error: e instanceof Error && /espacio/.test(e.message) ? e.message : 'No se pudo guardar el modelo' }); }
} } } });
