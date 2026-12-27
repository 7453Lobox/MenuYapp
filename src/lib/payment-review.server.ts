import { applyPayment, readPricing } from './billing.server';
import { MODULE_KEYS, MODULE_NAME, type PlanId } from './billing';
import { cop } from './money';
import { country, fullPhone } from './country';
import { database, rows } from './db.server';
import { askAgainText, methodName, normalizeThanks, PROOF_MAX, PROOF_MONTHS, thanksText, type Thanks } from './payment-notice';
import { MODULE_INFO, type Modules } from './pos';
import { publish } from './realtime.server';
import { audit } from './session.server';

type Conn = Parameters<typeof rows>[0];
const SIGN: [RegExp, string][] = [[/^ffd8ff/, 'image/jpeg'], [/^89504e47/, 'image/png'], [/^52494646.{8}57454250/, 'image/webp']];
/** The content decides the type, never what the browser says. */
export function readProof(v: string): { type: string; body: Buffer } {
  const body = Buffer.from(v.slice(v.indexOf(',') + 1), 'base64'), type = SIGN.find(([re]) => re.test(body.subarray(0, 12).toString('hex')))?.[1];
  if (!type) throw new Error('La captura no es válida. Usa una imagen JPG, PNG o WEBP.');
  if (body.length > PROOF_MAX) throw new Error('La captura pesa demasiado.');
  return { type, body };
}
export async function saveProof(conn: Conn, id: string, image: string) {
  const { type, body } = readProof(image);
  await conn.execute('INSERT INTO payment_proofs(tenant_id,payment_id,type,bytes,created_at) VALUES ({T},?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE type=VALUES(type),bytes=VALUES(bytes),created_at=VALUES(created_at)', [id, type, body as unknown as string]);
  await conn.execute("UPDATE payments SET proof_at=UTC_TIMESTAMP(3),proof_via='file',review='',review_note='' WHERE tenant_id={T} AND id=?", [id]);
}
/** Screenshots have bank data: they are not kept longer than promised. */
export const purgeProofs = () => database().execute(`/*all-tenants*/ DELETE FROM payment_proofs WHERE created_at<UTC_TIMESTAMP()-INTERVAL ${PROOF_MONTHS} MONTH`);
const g = globalThis as { __myProofs?: ReturnType<typeof setInterval> };
export function startProofCleaning() {
  if (g.__myProofs || !process.env['MYSQL_URL']) return;
  const run = () => { void purgeProofs().catch(() => console.error('No se pudieron borrar capturas antiguas')); };
  g.__myProofs = setInterval(run, 12 * 3_600_000); g.__myProofs.unref(); setTimeout(run, 60_000).unref();
}
const asImage = (r: { type: string; bytes: Buffer } | undefined) => (r ? `data:${r.type};base64,${Buffer.from(r.bytes).toString('base64')}` : null);
/** One payment waiting at a time, or the same money could be charged twice. Called with the subscription locked. */
export const waitingPayment = async (conn: Conn) => (await rows<{ reference: string }>(conn, "SELECT reference FROM payments WHERE tenant_id={T} AND status='pending' AND method<>'wompi' LIMIT 1"))[0] ?? null;
export const WAITING = 'Ya tienes un pago en revisión. Si te equivocaste, usa «Corregir o reintentar».';

/* ---------------- the restaurant ---------------- */
const mine = async (conn: Conn, reference: string) => (await rows<{ id: string; status: string; method: string; concept: string; amount: number }>(conn, 'SELECT id,status,method,concept,amount FROM payments WHERE tenant_id={T} AND reference=? FOR UPDATE', [reference]))[0];
export async function myProof(reference: string) {
  return asImage((await rows<{ type: string; bytes: Buffer }>(database(), 'SELECT x.type,x.bytes FROM payment_proofs x JOIN payments p ON p.id=x.payment_id WHERE x.tenant_id={T} AND p.reference=?', [reference]))[0]);
}
export async function changeMine(reference: string, image: string | null) {
  const conn = await database().getConnection();
  let p: Awaited<ReturnType<typeof mine>>;
  try {
    await conn.beginTransaction();
    p = await mine(conn, reference);
    if (!p || p.status !== 'pending' || p.method === 'wompi') throw new Error('Ese pago ya no está en revisión.');
    if (image) await saveProof(conn, p.id, image);
    else await conn.execute("UPDATE payments SET status='failed',review='cancelled',review_note='' WHERE tenant_id={T} AND id=?", [p.id]);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  await audit(image ? 'payment.proof' : 'payment.cancel', `${p.concept} · ${cop(Number(p.amount))}`, null, undefined, { ref: reference });
  publish({ type: 'billing' });
  if (image) void tellOwner(reference);
}
/** Email to whoever charges (PAYMENT_NOTIFY_EMAIL). Without a link on purpose. */
export async function tellOwner(reference: string) {
  const to = process.env['PAYMENT_NOTIFY_EMAIL']; if (!to) return;
  try {
    const c = await contact(reference), { sendMail } = await import('./mail.server');
    if (c) await sendMail(to, `Pago por confirmar · ${c.restaurant}`, `${c.restaurant}\n${c.concept}\n${cop(c.amount)} COP · ${methodName(c.method)}\nReferencia: ${reference}\n\nRevísalo en tu panel, en «Pagos por confirmar».`);
  } catch { console.error('No se pudo avisar de un pago por confirmar'); }
}

/* ---------------- Super Admin ---------------- */
type Contact = { tenant: number; restaurant: string; country: string; concept: string; amount: number; method: string; no: number; plan: string; name: string; email: string; phone: string; brand: string | null; modules: string | null };
const parse = (v: string | null): Record<string, unknown> => { try { return v ? JSON.parse(v) as Record<string, unknown> : {}; } catch { return {}; } };
export const phoneOf = (c: { phone: string; brand: string | null; country: string }) => { const v = fullPhone(c.phone || String(parse(c.brand)['whatsapp'] ?? ''), country(c.country).code); return /^\d{10,15}$/.test(v) ? v : ''; };
export const CONTACT = `COALESCE(a.display_name,'') AS name,COALESCE(a.email,'') AS email,COALESCE(a.phone,'') AS phone,(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='brand') AS brand`;
export const OWNER = "LEFT JOIN accounts a ON a.id=(SELECT r.user_id FROM user_roles r WHERE r.tenant_id=t.id AND r.role='owner' LIMIT 1)";
export async function contact(reference: string) {
  const [c] = await rows<Contact>(database(), `/*all-tenants*/ SELECT t.id AS tenant,t.name AS restaurant,t.country,p.concept,p.amount,p.method,p.invoice_no AS no,COALESCE(s.plan,'pro') AS plan,${CONTACT},(SELECT value FROM site_settings x WHERE x.tenant_id=t.id AND x.\`key\`='modules') AS modules
    FROM payments p JOIN tenants t ON t.id=p.tenant_id LEFT JOIN subscriptions s ON s.tenant_id=t.id ${OWNER} WHERE p.reference=?`, [reference]);
  return c ? { ...c, amount: Number(c.amount), no: Number(c.no) } : null;
}
export async function readThanks(): Promise<Thanks> {
  const [r] = await rows<{ value: string | null }>(database(), "SELECT value FROM platform_settings WHERE `key`='thanks'");
  return normalizeThanks(parse(r?.value ?? null));
}
export async function saveThanks(t: Thanks) {
  await database().execute("INSERT INTO platform_settings(`key`,value) VALUES ('thanks',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(normalizeThanks(t))]);
  await audit('payment.thanks');
}
export type Sent = { restaurant: string; text: string; wa: string; email: string; mail: 'sent' | 'off' | 'failed' };
export async function send(c: Contact, m: { subject: string; text: string }): Promise<Sent> {
  const { mailReady, sendMail } = await import('./mail.server'), phone = phoneOf(c);
  let mail: Sent['mail'] = 'off';
  if (mailReady() && c.email) mail = await sendMail(c.email, m.subject, m.text) ? 'sent' : 'failed';
  return { restaurant: c.restaurant, text: m.text, email: c.email, mail, wa: phone ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(m.text)}` : '' };
}
export async function superProof(reference: string) {
  return asImage((await rows<{ type: string; bytes: Buffer }>(database(), '/*all-tenants*/ SELECT x.type,x.bytes FROM payment_proofs x JOIN payments p ON p.id=x.payment_id WHERE p.reference=?', [reference]))[0]);
}
const GONE = 'Este pago ya no está pendiente. Actualiza la lista.';
export async function confirmHere(reference: string): Promise<Sent | null> {
  if (!await applyPayment(reference)) throw new Error(GONE);
  const c = await contact(reference); if (!c) return null;
  await audit('payment.confirm', `${c.concept} · ${cop(c.amount)}`, null, undefined, { ref: reference, tenant: c.tenant });
  publish({ type: 'billing' }, c.tenant); publish({ type: 'menu' }, c.tenant);
  // From here the payment is already applied: a problem with the message must not look like a failed confirmation.
  try {
    const on = parse(c.modules) as Partial<Modules>, pr = await readPricing(), k = MODULE_KEYS.find((x) => { const m = pr.modules[x]; return !on[x] && !m.soon && m.price > 0 && m.plans.includes(c.plan as PlanId); });
    const product = k ? { name: MODULE_NAME[k], desc: pr.modules[k].desc || MODULE_INFO.find((x) => x.key === k)?.desc || '', price: pr.modules[k].price } : null;
    return await send(c, thanksText(await readThanks(), { name: c.name, restaurant: c.restaurant, plan: c.concept, turn: c.no, product }));
  } catch { console.error('No se pudo preparar el agradecimiento'); return null; }
}
export async function answer(reference: string, rejected: boolean, note: string): Promise<Sent | null> {
  const [r] = await database().execute(`/*all-tenants*/ UPDATE payments SET ${rejected ? "status='failed',review='rejected'" : "review='resend'"},review_note=? WHERE reference=? AND status='pending' AND method<>'wompi'`, [note, reference]);
  if (!(r as { affectedRows: number }).affectedRows) throw new Error(GONE);
  const c = await contact(reference); if (!c) return null;
  await audit(rejected ? 'payment.reject' : 'payment.resend', note, null, undefined, { ref: reference, tenant: c.tenant });
  publish({ type: 'billing' }, c.tenant);
  return send(c, askAgainText({ name: c.name, restaurant: c.restaurant, reference, note, rejected }));
}
