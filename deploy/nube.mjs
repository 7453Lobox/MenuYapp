// Copias fuera del servidor: Cloudflare R2 (o cualquier almacén compatible con S3). Sin programas adicionales, solo Node.
// Uso:  node nube.mjs probar | subir ARCHIVO | lista | bajar NOMBRE DESTINO | abrir ARCHIVO DESTINO | clave
// Lee R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY y BACKUP_KEY del archivo .env indicado con --env-file.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { open, rename, rm, stat } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import { pipeline } from 'node:stream/promises';

const env = (k) => { const v = process.env[k]; if (!v) throw new Error(`Falta ${k} en el archivo .env`); return v; };
const DIR = 'menuyapp/', NAME = /^menuyapp\/(\d{8})-\d{6}\.copia$/, DAYS = 30, MONTHS = 12;
const sha = (v) => createHash('sha256').update(v).digest('hex'), mac = (k, v) => createHmac('sha256', k).update(v).digest();
const enc = (v) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** Firma de Amazon S3 (versión 4). El contenido va protegido por HTTPS y se comprueba con su huella al terminar. */
function ask(method, key, { query = {}, headers = {}, file, size, to } = {}) {
  const base = new URL(env('R2_ENDPOINT')), local = ['127.0.0.1', 'localhost'].includes(base.hostname);
  if (base.protocol !== 'https:' && !local) throw new Error('R2_ENDPOINT debe empezar por https://');
  const path = `/${[env('R2_BUCKET'), ...key.split('/')].filter((x, i, l) => x || i === l.length - 1).map(enc).join('/')}`, now = new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''), day = now.slice(0, 8);
  const qs = Object.entries(query).map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join('&');
  const h = { ...headers, host: base.host, 'x-amz-content-sha256': file ? 'UNSIGNED-PAYLOAD' : sha(''), 'x-amz-date': now }, names = Object.keys(h).sort(), signed = names.join(';');
  const text = [method, path, qs, ...names.map((k) => `${k}:${h[k]}`), '', signed, h['x-amz-content-sha256']].join('\n'), scope = `${day}/auto/s3/aws4_request`;
  const sign = createHmac('sha256', mac(mac(mac(mac(`AWS4${env('R2_SECRET_ACCESS_KEY')}`, day), 'auto'), 's3'), 'aws4_request')).update(['AWS4-HMAC-SHA256', now, scope, sha(text)].join('\n')).digest('hex');
  return new Promise((ok, no) => {
    const req = (local && base.protocol === 'http:' ? http : https).request({ method, hostname: base.hostname, port: base.port || undefined, path: path + (qs ? `?${qs}` : ''), timeout: 60_000,
      headers: { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${env('R2_ACCESS_KEY_ID')}/${scope}, SignedHeaders=${signed}, Signature=${sign}`, ...(file ? { 'content-length': size } : {}) } }, async (res) => {
      try {
        if (to && res.statusCode === 200) { await pipeline(res, createWriteStream(to, { mode: 0o600 })); ok({ headers: res.headers, body: '' }); return; }
        let body = ''; res.setEncoding('utf8'); for await (const x of res) body += x;
        if (res.statusCode >= 300) { const code = /<Code>([^<]+)/.exec(body)?.[1] ?? String(res.statusCode); no(Object.assign(new Error(WHY[code] ?? `Cloudflare respondió: ${code}`), { code })); return; }
        ok({ headers: res.headers, body });
      } catch (e) { no(e); }
    });
    req.on('timeout', () => req.destroy(new Error('Cloudflare no respondió a tiempo'))); req.on('error', no);
    if (file) createReadStream(file).on('error', (e) => req.destroy(e)).pipe(req); else req.end();
  });
}
const WHY = { NoSuchBucket: 'El depósito (bucket) no existe. Revisa el nombre.', InvalidAccessKeyId: 'La clave de acceso no es válida.', SignatureDoesNotMatch: 'La clave secreta no es correcta.', AccessDenied: 'La clave no tiene permiso para leer y escribir en ese depósito.', Unauthorized: 'La clave no es válida o ya venció.', 403: 'La clave no tiene permiso en ese depósito.', 401: 'La clave no es válida o ya venció.' };

/* Archivo: "MYCOPIA1" · sal (16) · nonce (12) · contenido cifrado con AES-256-GCM · sello (16) */
const MAGIC = Buffer.from('MYCOPIA1');
const keyOf = (salt) => { const k = env('BACKUP_KEY').replace(/[^A-Za-z0-9]/g, '').toUpperCase(); if (k.length < 32) throw new Error('BACKUP_KEY es muy corta'); return Buffer.from(hkdfSync('sha256', k, salt, 'menuyapp-copia', 32)); };
async function close(from, to) {
  const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', keyOf(salt), iv), md5 = createHash('md5');
  await pipeline(createReadStream(from), c, async function* (src) { const head = Buffer.concat([MAGIC, salt, iv]); md5.update(head); yield head; for await (const x of src) { md5.update(x); yield x; } const tag = c.getAuthTag(); md5.update(tag); yield tag; }, createWriteStream(to, { mode: 0o600 }));
  return md5.digest();
}
async function unlock(from, to) {
  const { size } = await stat(from), f = await open(from), head = Buffer.alloc(36), tag = Buffer.alloc(16);
  try { await f.read(head, 0, 36, 0); await f.read(tag, 0, 16, size - 16); } finally { await f.close(); }
  if (size < 53 || !head.subarray(0, 8).equals(MAGIC)) throw new Error('Ese archivo no es una copia de MenuyApp');
  const d = createDecipheriv('aes-256-gcm', keyOf(head.subarray(8, 24)), head.subarray(24, 36)); d.setAuthTag(tag);
  try { await pipeline(createReadStream(from, { start: 36, end: size - 17 }), d, createWriteStream(`${to}.parcial`, { mode: 0o600 })); }
  catch (e) { await rm(`${to}.parcial`, { force: true }); throw e.code?.startsWith?.('E') ? e : new Error('No se pudo abrir: la clave de recuperación no es la de esta copia, o el archivo está dañado'); }
  await rename(`${to}.parcial`, to);
}
async function list() {
  const out = []; let next = '';
  do {
    const { body } = await ask('GET', '', { query: { 'list-type': '2', prefix: DIR, ...(next ? { 'continuation-token': next } : {}) } });
    for (const [, x] of body.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) { const key = /<Key>([^<]+)/.exec(x)?.[1] ?? ''; if (NAME.test(key)) out.push({ key, size: Number(/<Size>(\d+)/.exec(x)?.[1] ?? 0) }); }
    next = /<IsTruncated>true/.test(body) ? (/<NextContinuationToken>([^<]+)/.exec(body)?.[1] ?? '').replace(/&amp;/g, '&') : '';
  } while (next);
  return out.sort((a, b) => (a.key < b.key ? 1 : -1));
}
/** Quedan los últimos 30 días y, de cada mes anterior, la primera copia (12 meses). Nunca borra otra cosa. */
export function toDelete(keys, today = new Date()) {
  const day = (k) => NAME.exec(k)?.[1] ?? '', iso = (d) => d.toISOString().slice(0, 10).replace(/-/g, ''), limit = iso(new Date(today.getTime() - DAYS * 86_400_000)), old = iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - MONTHS, 1)));
  const first = new Map(); for (const k of [...keys].filter(day).sort()) if (!first.has(day(k).slice(0, 6))) first.set(day(k).slice(0, 6), k);
  return keys.filter((k) => day(k) && day(k) < limit && !(first.get(day(k).slice(0, 6)) === k && day(k) >= old));
}
async function put(file, key) {
  const tmp = `${file}.cifrada`;
  try {
    const md5 = await close(file, tmp), { size } = await stat(tmp);
    if (size > 4.9e9) throw new Error('La copia pesa más de 4,9 GB. Escríbenos para dividirla.');
    const r = await ask('PUT', key, { file: tmp, size, headers: { 'content-md5': md5.toString('base64') } });
    if ((r.headers.etag ?? '').replace(/"/g, '') !== md5.toString('hex')) throw new Error('La copia llegó incompleta a Cloudflare');
    return size;
  } finally { await rm(tmp, { force: true }); }
}
const [cmd, a, b] = process.argv.slice(2);
const DO = {
  clave: async () => { const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; console.log([...randomBytes(40)].map((x) => abc[x % 32]).join('').match(/.{5}/g).join('-')); },
  probar: async () => { const f = `/tmp/menuyapp-prueba-${process.pid}`, k = `${DIR}prueba-${process.pid}`; const { writeFile, readFile } = await import('node:fs/promises'), text = randomBytes(2000).toString('hex'); await writeFile(f, text, { mode: 0o600 });
    try { await put(f, k); await ask('GET', k, { to: `${f}.b` }); await unlock(`${f}.b`, `${f}.c`); if (await readFile(`${f}.c`, 'utf8') !== text) throw new Error('La copia de prueba volvió distinta'); await list(); } finally { await ask('DELETE', k).catch(() => undefined); for (const x of ['', '.b', '.c']) await rm(f + x, { force: true }); } console.log('ok'); },
  subir: async () => { const key = `${DIR}${a.split('/').pop().replace(/\..*$/, '')}.copia`; if (!NAME.test(key)) throw new Error('Nombre de copia no válido'); console.log(await put(a, key)); for (const k of toDelete((await list()).map((x) => x.key))) await ask('DELETE', k); },
  lista: async () => { for (const x of await list()) console.log(`${x.key.slice(DIR.length, -6)}  ${(x.size / 1048576).toFixed(1)} MB`); },
  bajar: async () => { await ask('GET', `${DIR}${a}.copia`, { to: `${b}.cifrada` }); try { await unlock(`${b}.cifrada`, b); } finally { await rm(`${b}.cifrada`, { force: true }); } },
  abrir: async () => unlock(a, b),
};
if (DO[cmd]) DO[cmd]().catch((e) => { console.error(e.message); process.exit(1); });
else if (cmd) { console.error('Orden desconocida'); process.exit(1); }
