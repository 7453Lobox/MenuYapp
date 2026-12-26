/**
 * Facturación electrónica (Fase 3): queue, provider client (Factus V2) and encrypted credentials.
 * A sale is never blocked by the provider: the invoice waits as "pending" and is retried on its own.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { database } from './db.server';
import { tenantId } from './tenant.server';
import {
  DEFAULT_EINVOICE, FACTUS_URL, factusBill, factusCreditNote, resolutionText, retryDelayMin,
  type EInvoiceConfig, type EInvoiceCustomer, type EInvoiceInfo, type EInvoiceSecrets, type FactusBill, type InvoiceLine,
} from './einvoice';
import type { PayMethod } from './pos';

type Conn = Pool | PoolConnection;
/** Errors written for the user (they reach the panel as they are). */
class EInvoiceError extends Error { override name = 'EInvoiceError'; }
export const db = () => database();
type Val = string | number | boolean | null;
const q = async <T>(c: Conn, sql: string, v: Val[] = []) => (await c.execute<RowDataPacket[]>(sql, v))[0] as T[];
const run = async (c: Conn, sql: string, v: Val[] = []) => (await c.execute<ResultSetHeader>(sql, v))[0];

/* ---------------- settings ---------------- */
export async function readConfig(c: Conn = database()): Promise<EInvoiceConfig> {
  const [r] = await q<{ value: string | null }>(c, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='einvoice'");
  try {
    const v = r?.value ? (JSON.parse(r.value) as Partial<EInvoiceConfig>) : {};
    return { ...DEFAULT_EINVOICE, ...v, resolution: { ...DEFAULT_EINVOICE.resolution, ...v.resolution }, issuer: { ...DEFAULT_EINVOICE.issuer, ...v.issuer }, tax: { ...DEFAULT_EINVOICE.tax, ...v.tax } };
  } catch { return { ...DEFAULT_EINVOICE }; }
}
export async function writeConfig(cfg: EInvoiceConfig) {
  await run(database(), "INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'einvoice',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify(cfg)]);
}

/* ---------------- credentials (AES-256-GCM with FE_SECRET_KEY from .env) ---------------- */
function key(): Buffer {
  const k = process.env['FE_SECRET_KEY'];
  if (!k || k.length < 32) throw new EInvoiceError('Falta FE_SECRET_KEY en el .env del servidor (mínimo 32 caracteres)');
  return createHash('sha256').update(k).digest();
}
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), data.toString('base64')].join('.');
}
export function decryptSecret(box: string): string {
  const [v, iv, tag, data] = box.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Credenciales guardadas no válidas');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
}
export const secretKeyReady = () => { try { key(); return true; } catch { return false; } };
async function readSecrets(c: Conn = database()): Promise<EInvoiceSecrets | null> {
  const [r] = await q<{ value: string | null }>(c, "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='einvoice_secret'");
  if (!r?.value) return null;
  return JSON.parse(decryptSecret(r.value)) as EInvoiceSecrets;
}
/** Which credentials are saved (never their values). */
export async function secretsStatus() {
  const [r] = await q<{ value: string | null }>(database(), "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='einvoice_secret'");
  if (!r?.value) return { saved: false, username: '' };
  try { const s = JSON.parse(decryptSecret(r.value)) as EInvoiceSecrets; return { saved: true, username: s.username }; } catch { return { saved: false, username: '' }; }
}
/** Empty fields keep what was saved before. */
export async function writeSecrets(next: Partial<EInvoiceSecrets>) {
  let prev: EInvoiceSecrets | null = null;
  try { prev = await readSecrets(); } catch { prev = null; }
  const merged: EInvoiceSecrets = {
    username: next.username?.trim() || prev?.username || '', password: next.password || prev?.password || '',
    clientId: next.clientId?.trim() || prev?.clientId || '', clientSecret: next.clientSecret || prev?.clientSecret || '',
  };
  await run(database(), "INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'einvoice_secret',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [encryptSecret(JSON.stringify(merged))]);
  tokens.clear();
}

/* ---------------- Factus client ---------------- */
type Reply = { status: number; body: Record<string, unknown> };
const tokens = new Map<string, { token: string; until: number }>();
const baseUrl = (cfg: EInvoiceConfig) => (process.env['FACTUS_BASE_URL'] || FACTUS_URL[cfg.environment]).replace(/\/$/, '');
async function http(url: string, init: RequestInit, ms = 15_000): Promise<Reply> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal, headers: { Accept: 'application/json', ...(init.headers ?? {}) } });
    const text = await r.text();
    let body: Record<string, unknown> = {};
    try { body = text ? (JSON.parse(text) as Record<string, unknown>) : {}; } catch { body = { message: text.slice(0, 300) }; }
    return { status: r.status, body };
  } catch (e) {
    return { status: 0, body: { message: e instanceof Error && e.name === 'AbortError' ? 'El proveedor no respondió a tiempo' : 'No hay conexión con el proveedor' } };
  } finally { clearTimeout(timer); }
}
async function token(cfg: EInvoiceConfig, s: EInvoiceSecrets): Promise<string> {
  const id = `${baseUrl(cfg)}|${s.username}`;
  const hit = tokens.get(id);
  if (hit && hit.until > Date.now()) return hit.token;
  const r = await http(`${baseUrl(cfg)}/oauth/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'password', client_id: s.clientId, client_secret: s.clientSecret, username: s.username, password: s.password }).toString(),
  });
  const t = r.body['access_token'];
  if (r.status !== 200 || typeof t !== 'string') throw new ProviderError(r.status === 0 ? String(r.body['message']) : 'El proveedor rechazó las credenciales', r.status === 0);
  tokens.set(id, { token: t, until: Date.now() + (Number(r.body['expires_in'] ?? 3600) - 120) * 1000 });
  return t;
}
class ProviderError extends Error { constructor(msg: string, readonly temporary: boolean) { super(msg); } }
async function api(cfg: EInvoiceConfig, s: EInvoiceSecrets, method: string, path: string, body?: unknown): Promise<Reply> {
  let r: Reply = { status: 0, body: {} };
  for (let i = 0; i < 2; i++) {
    const t = await token(cfg, s);
    r = await http(`${baseUrl(cfg)}${path}`, { method, headers: { Authorization: `Bearer ${t}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (r.status !== 401) return r;
    tokens.clear();
  }
  return r;
}
/** Readable reason from a provider answer (validation errors included). */
export function providerMessage(r: Reply): string {
  const msg = typeof r.body['message'] === 'string' ? r.body['message'] : '';
  const data = r.body['data'] as Record<string, unknown> | undefined;
  const errs = r.body['errors'] ?? data?.['errors'];
  let detail = '';
  if (errs && typeof errs === 'object') detail = Object.values(errs as Record<string, unknown>).flat().map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' · ');
  return [msg, detail].filter(Boolean).join(': ').slice(0, 480) || `Respuesta ${r.status} del proveedor`;
}

/** Test the credentials and list the active numbering ranges (invoices "21", credit notes "22"). */
export async function testConnection() {
  const cfg = await readConfig();
  const s = await readSecrets();
  if (!s?.username || !s.password || !s.clientId || !s.clientSecret) throw new EInvoiceError('Guarda primero las cuatro credenciales del proveedor');
  let r: Reply;
  try { r = await api(cfg, s, 'GET', '/v2/numbering-ranges?filter[is_active]=1'); } catch (e) { throw new EInvoiceError(e instanceof Error ? e.message : 'No se pudo conectar'); }
  if (r.status !== 200) throw new EInvoiceError(providerMessage(r));
  const list = Array.isArray(r.body['data']) ? (r.body['data'] as Record<string, unknown>[]) : [];
  return list.map((x) => ({
    id: Number(x['id']), document: String(x['document'] ?? ''), prefix: String(x['prefix'] ?? ''), resolution: String(x['resolution_number'] ?? ''),
    from: Number(x['from'] ?? 0), to: Number(x['to'] ?? 0), current: Number(x['current'] ?? 0), startDate: String(x['start_date'] ?? ''), endDate: String(x['end_date'] ?? ''),
  }));
}

/* ---------------- queue ---------------- */
type Row = {
  id: string; receipt_id: string; reference: string; status: string; payload: string; number: string | null; attempts: number;
  void_reason: string | null; credit_status: string | null; credit_attempts: number;
};
/** Creates the pending invoice of a new receipt (inside the charge transaction). */
export async function queueInvoice(c: Conn, receiptId: string, ref: string, lines: InvoiceLine[], customer: EInvoiceCustomer | null, method: PayMethod, observation: string) {
  // Until the provider's credentials are saved nothing is issued, so nothing piles up as failed.
  if (!(await q(c, "SELECT 1 AS x FROM site_settings WHERE tenant_id={T} AND `key`='einvoice_secret'")).length) return;
  const cfg = await readConfig(c);
  const payload = factusBill(ref, lines, customer, method, cfg, observation);
  await run(c, `INSERT INTO einvoices(tenant_id,id,receipt_id,reference,status,payload,environment,attempts,next_try_at,created_at,customer_name)
    VALUES ({T},?,?,?,'pending',?,?,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),?)`, [randomUUID(), receiptId, ref, JSON.stringify(payload), cfg.environment, customer?.name.trim().slice(0, 120) ?? '']);
}
/** The receipt was voided: cancel an invoice never sent, or ask for the credit note. */
export async function voidInvoice(c: Conn, receiptId: string, reason: string) {
  const [r] = await q<Row>(c, 'SELECT * FROM einvoices WHERE tenant_id={T} AND receipt_id=? FOR UPDATE', [receiptId]);
  if (!r || r.status === 'cancelled') return;
  if (r.status !== 'issued' && Number(r.attempts) === 0) { await run(c, "UPDATE einvoices SET status='cancelled', void_reason=? WHERE tenant_id={T} AND id=?", [reason.slice(0, 160), r.id]); return; }
  await run(c, "UPDATE einvoices SET void_reason=?, credit_status='pending', next_try_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?", [reason.slice(0, 160), r.id]);
}

const busy = new Set<string>();
/** Sends what is due for one invoice: the invoice, then its credit note if the receipt was voided. */
async function sendDue(id: string) {
  if (busy.has(id)) return;
  busy.add(id);
  const db = database();
  try {
    const [r] = await q<Row>(db, 'SELECT * FROM einvoices WHERE tenant_id={T} AND id=?', [id]);
    if (!r) return;
    const cfg = await readConfig(db);
    let s: EInvoiceSecrets | null = null;
    try { s = await readSecrets(db); } catch { s = null; }
    const later = async (col: 'attempts' | 'credit_attempts', err: string, n: number, field: 'last_error' | 'credit_error') =>
      run(db, `UPDATE einvoices SET ${col}=?, ${field}=?, next_try_at=UTC_TIMESTAMP(3) + INTERVAL ? MINUTE WHERE tenant_id={T} AND id=?`, [n, err.slice(0, 480), retryDelayMin(n), id]);
    if (!s) { await later('attempts', 'Faltan las credenciales del proveedor ', Number(r.attempts) + 1, 'last_error'); return; }
    const bill = JSON.parse(r.payload) as FactusBill;
    if (r.status === 'pending' || r.status === 'rejected') {
      const n = Number(r.attempts) + 1;
      let res: Reply;
      try { res = await api(cfg, s, 'POST', '/v2/bills/validate', bill); } catch (e) { await later('attempts', e instanceof Error ? e.message : 'Error', n, 'last_error'); return; }
      const data = (res.body['data'] ?? {}) as Record<string, unknown>;
      const bills = (data['bill'] ?? data) as Record<string, unknown>;
      const links = (bills['links'] ?? data['links'] ?? {}) as Record<string, unknown>;
      if ((res.status === 200 || res.status === 201) && bills['number'] && bills['cufe']) {
        await run(db, `UPDATE einvoices SET status='issued', number=?, cufe=?, qr_url=?, public_url=?, attempts=?, last_error='', issued_at=UTC_TIMESTAMP(3), next_try_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?`,
          [String(bills['number']).slice(0, 30), String(bills['cufe']).slice(0, 120), String(links['qr'] ?? bills['qr'] ?? '').slice(0, 500), String(links['public_url'] ?? bills['public_url'] ?? '').slice(0, 500), n, id]);
      } else if (res.status === 409) {
        // A previous attempt stayed unvalidated at the provider: delete it by reference and send again.
        await api(cfg, s, 'DELETE', `/v2/bills/destroy/reference/${encodeURIComponent(r.reference)}`).catch(() => null);
        await later('attempts', 'Había un envío anterior sin validar; se reintenta', n, 'last_error');
        return;
      } else if (res.status === 400 || res.status === 422) {
        await run(db, "UPDATE einvoices SET status='rejected', attempts=?, last_error=? WHERE tenant_id={T} AND id=?", [n, providerMessage(res), id]);
        return;
      } else { await later('attempts', providerMessage(res), n, 'last_error'); return; }
    }
    const [now] = await q<Row>(db, 'SELECT * FROM einvoices WHERE tenant_id={T} AND id=?', [id]);
    if (now?.status === 'issued' && now.credit_status === 'pending' && now.number) {
      const n = Number(now.credit_attempts) + 1;
      let res: Reply;
      try { res = await api(cfg, s, 'POST', '/v2/credit-notes/validate', factusCreditNote(bill, now.number, cfg, now.void_reason ?? 'Anulación')); }
      catch (e) { await later('credit_attempts', e instanceof Error ? e.message : 'Error', n, 'credit_error'); return; }
      const data = (res.body['data'] ?? {}) as Record<string, unknown>;
      const note = (data['credit_note'] ?? data) as Record<string, unknown>;
      if ((res.status === 200 || res.status === 201) && note['number']) {
        await run(db, "UPDATE einvoices SET credit_status='issued', credit_number=?, credit_cufe=?, credit_attempts=?, credit_error='', credit_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?",
          [String(note['number']).slice(0, 30), String(note['cude'] ?? note['cufe'] ?? '').slice(0, 120), n, id]);
      } else if (res.status === 400 || res.status === 422) {
        await run(db, "UPDATE einvoices SET credit_status='rejected', credit_attempts=?, credit_error=? WHERE tenant_id={T} AND id=?", [n, providerMessage(res), id]);
      } else await later('credit_attempts', providerMessage(res), n, 'credit_error');
    }
  } catch (e) {
    console.error('Facturación: error', e instanceof Error ? e.message.slice(0, 200) : 'Error');
  } finally { busy.delete(id); }
}

/** Right after charging: try to issue it now so the printed receipt carries the CUFE (waits up to ~12 s). */
export async function emitNow(receiptId: string) {
  const [r] = await q<{ id: string }>(database(), "SELECT id FROM einvoices WHERE tenant_id={T} AND receipt_id=? AND status IN ('pending','rejected')", [receiptId]);
  if (!r) return;
  await Promise.race([sendDue(r.id), new Promise((ok) => setTimeout(ok, 12_000))]);
}
/** Credit note right after a void (does not wait for long). */
export async function settleVoidNow(receiptId: string) {
  const [r] = await q<{ id: string }>(database(), "SELECT id FROM einvoices WHERE tenant_id={T} AND receipt_id=? AND credit_status='pending'", [receiptId]);
  if (r) await Promise.race([sendDue(r.id), new Promise((ok) => setTimeout(ok, 8_000))]);
}
const lastSweep = new Map<number, number>();
/** Retries what is due, at most every 20 s; called from the till's polling, never blocks it. */
export function sweep() {
  const t = tenantId();
  if (Date.now() - (lastSweep.get(t) ?? 0) < 20_000) return;
  lastSweep.set(t, Date.now());
  void (async () => {
    const due = await q<{ id: string }>(database(), `SELECT id FROM einvoices WHERE tenant_id={T} AND next_try_at<=UTC_TIMESTAMP(3) AND (status='pending' OR (status='issued' AND credit_status='pending')) ORDER BY next_try_at LIMIT 10`);
    for (const r of due) await sendDue(r.id);
  })().catch(() => null);
}
/** "Reintentar" from the till: sends it again now (also a rejected one, after fixing the settings). */
export async function retry(id: string) {
  await run(database(), "UPDATE einvoices SET status=IF(status='rejected','pending',status), credit_status=IF(credit_status='rejected','pending',credit_status), next_try_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=? AND status<>'cancelled'", [id]);
  await Promise.race([sendDue(id), new Promise((ok) => setTimeout(ok, 12_000))]);
}

/* ---------------- reading ---------------- */
/** DATETIME from mysql2 (a Date with timezone Z, or a string) to ISO. */
const toIso = (v: unknown) => (v instanceof Date ? v.toISOString() : new Date(`${String(v).replace(' ', 'T')}Z`).toISOString());
export type EInvoiceRow = EInvoiceInfo & { id: string; receiptId: string; reference: string; createdAt: string; customer: string };
const toInfo = (r: Record<string, unknown>, cfg: EInvoiceConfig = DEFAULT_EINVOICE): EInvoiceInfo => ({
  status: r['status'] as EInvoiceInfo['status'], number: String(r['number'] ?? ''), cufe: String(r['cufe'] ?? ''), qr: String(r['qr_url'] ?? ''),
  error: String(r['last_error'] ?? ''), attempts: Number(r['attempts'] ?? 0),
  credit: (r['credit_status'] ?? null) as EInvoiceInfo['credit'], creditNumber: String(r['credit_number'] ?? ''), creditError: String(r['credit_error'] ?? ''),
  print: { issuer: cfg.issuer.name, nit: cfg.issuer.nit, resolution: resolutionText(cfg.resolution), taxRate: cfg.tax.kind === 'inc' && cfg.tax.included ? cfg.tax.rate : 0, sandbox: r['environment'] !== 'production' },
});
/** Invoice of each receipt (for the receipts the till shows and prints). */
export async function infoFor(c: Conn, receiptIds: string[]): Promise<Map<string, EInvoiceInfo>> {
  if (!receiptIds.length) return new Map();
  const list = await q<Record<string, unknown>>(c, `SELECT * FROM einvoices WHERE tenant_id={T} AND receipt_id IN (${receiptIds.map(() => '?').join(',')})`, receiptIds);
  if (!list.length) return new Map();
  const cfg = await readConfig(c);
  return new Map(list.map((r) => [String(r['receipt_id']), toInfo(r, cfg)]));
}
/** Invoices that need attention at the till: pending, rejected, or a credit note not issued. */
export async function attention(): Promise<EInvoiceRow[]> {
  const list = await q<Record<string, unknown>>(database(), `SELECT * FROM einvoices WHERE tenant_id={T} AND (status IN ('pending','rejected') OR (status='issued' AND credit_status IN ('pending','rejected'))) ORDER BY created_at DESC LIMIT 50`);
  return list.map((r) => ({ ...toInfo(r), id: String(r['id']), receiptId: String(r['receipt_id']), reference: String(r['reference']), createdAt: toIso(r['created_at']), customer: String(r['customer_name'] ?? '') }));
}
/** Count for the cash close. */
export async function sessionCounts(c: Conn, sessionId: string) {
  const [r] = await q<{ issued: number; pending: number }>(c, `SELECT SUM(e.status='issued') AS issued, SUM(e.status IN ('pending','rejected')) AS pending
    FROM einvoices e JOIN receipts r ON r.id=e.receipt_id WHERE e.tenant_id={T} AND r.session_id=? AND r.voided_at IS NULL`, [sessionId]);
  return { issued: Number(r?.issued ?? 0), pending: Number(r?.pending ?? 0) };
}
/** Last number used in the configured range (for the warnings). */
export async function lastNumberUsed(): Promise<number | null> {
  const [r] = await q<{ n: string | null }>(database(), "SELECT number AS n FROM einvoices WHERE tenant_id={T} AND status='issued' ORDER BY issued_at DESC LIMIT 1");
  const m = r?.n?.match(/(\d+)$/);
  return m ? Number(m[1]) : null;
}
