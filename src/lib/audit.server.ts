/** The log cannot be edited unnoticed: every record carries the fingerprint of the previous one, made with a key that is not in the database. */
import { createHmac } from 'node:crypto';
import type { Change } from './audit';
import { database, rows } from './db.server';

type Row = { id: number; at: Date; tenant_ref: number | null; user_id: string | null; who: string; role: string; action: string; detail: string; ref: string; changes: string | null; op: string; ip: string; country: string; device: string; os: string; browser: string; seal_no: number | null; prev: string | null; hash: string | null };
const COLS = 'id,at,tenant_ref,user_id,who,role,action,detail,ref,changes,op,ip,country,device,os,browser,seal_no,prev,hash';
const START = '0'.repeat(64);
const print = (prev: string, r: Row) => createHmac('sha256', process.env['FE_SECRET_KEY'] || 'menuyapp')
  .update(JSON.stringify([prev, Number(r.id), new Date(r.at).toISOString(), r.tenant_ref, r.user_id, r.who, r.role, r.action, r.detail, r.ref, r.changes, r.op, r.ip, r.country, r.device, r.os, r.browser])).digest('hex');

let busy: Promise<void> = Promise.resolve(), timer: ReturnType<typeof setTimeout> | null = null;
/** Seals, in order, what has been written since last time. One at a time. */
export const seal = () => (busy = busy.catch(() => undefined).then(async () => {
  const db = database();
  let [last] = await rows<{ seal_no: number; hash: string }>(db, 'SELECT seal_no,hash FROM audit_log WHERE seal_no IS NOT NULL ORDER BY seal_no DESC LIMIT 1');
  for (;;) {
    const list = await rows<Row>(db, `SELECT ${COLS} FROM audit_log WHERE seal_no IS NULL ORDER BY id LIMIT 200`);
    if (!list.length) return;
    for (const r of list) {
      const n = Number(last?.seal_no ?? 0) + 1, prev = last?.hash ?? START, hash = print(prev, r);
      await db.execute('UPDATE audit_log SET seal_no=?,prev=?,hash=? WHERE id=? AND seal_no IS NULL', [n, prev, hash, r.id]);
      last = { seal_no: n, hash };
    }
    await db.execute("INSERT INTO platform_settings(`key`,value) VALUES ('audit_head',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [`${last!.seal_no}:${last!.hash}`]);
  }
}));
export const sealSoon = () => { timer ??= setTimeout(() => { timer = null; void seal().catch(() => console.error('Bitácora: no se pudo sellar')); }, 400); };

/** Walks the whole chain. A record edited, deleted or inserted by hand breaks it. */
export async function verify(): Promise<{ ok: boolean; total: number; broken: number | null }> {
  await seal();
  const db = database();
  // Read first: new records may arrive while the chain is walked, and those come after this point.
  const [head] = await rows<{ value: string }>(db, "SELECT value FROM platform_settings WHERE `key`='audit_head'");
  let from = 0, prev: string | null = null, total = 0, met = !head;
  for (;;) {
    const list: Row[] = await rows<Row>(db, `SELECT ${COLS} FROM audit_log WHERE seal_no>? ORDER BY seal_no LIMIT 1000`, [from]);
    if (!list.length) break;
    for (const r of list) {
      if (Number(r.seal_no) !== from + 1 || r.prev !== (prev ?? START) || r.hash !== print(r.prev ?? '', r)) return { ok: false, total, broken: Number(r.id) };
      from = Number(r.seal_no); prev = r.hash; total++; if (head?.value === `${from}:${prev}`) met = true;
    }
  }
  return { ok: met, total, broken: null };
}
export const packChanges = (c: Change[] | undefined) => (c?.length ? JSON.stringify(c).slice(0, 8000) : null);
