import { createHash } from 'node:crypto';
import { database, rows } from './db.server';
import { isStored, normalizeLook, SCREENS, type LoginLook } from './login-look';
import { forgetMemo, memo } from './memo.server';
import { imageBody } from './menu.server';

const KEY = 'login_look';
async function read(): Promise<{ look: LoginLook; custom: boolean }> {
  const [r] = await rows<{ value: string | null }>(database(), 'SELECT value FROM platform_settings WHERE `key`=?', [KEY]);
  let v: unknown = null;
  try { v = r?.value ? JSON.parse(r.value) : null; } catch { /* unreadable copy: the original */ }
  return { look: normalizeLook(v), custom: !!v };
}
export const readLook = () => memo(KEY, 60_000, read);

/** Saves the photos and their framing (`null` = the original ones) and drops the photos nobody uses any more. */
export async function saveLook(next: LoginLook | null) {
  const conn = await database().getConnection();
  try {
    await conn.beginTransaction();
    const used: string[] = [];
    if (next) {
      const out = structuredClone(next);
      for (const s of SCREENS) {
        if (!isStored(out[s].src)) {
          const { type, body } = imageBody(out[s].src), id = createHash('sha256').update(body).digest('hex').slice(0, 24);
          await conn.execute('INSERT IGNORE INTO platform_media(id,type,bytes,size) VALUES (?,?,?,?)', [id, type, body as unknown as string, body.length]);
          out[s].src = `/api/photo/${id}`;
        }
        if (!out[s].src.startsWith('/api/photo/')) continue;
        const id = out[s].src.slice(11);
        // Another tab may have replaced it in the meantime.
        if (!(await rows(conn, 'SELECT id FROM platform_media WHERE id=?', [id])).length) throw new Error('Esa foto ya no existe. Recarga la página y vuelve a subirla.');
        used.push(id);
      }
      await conn.execute('INSERT INTO platform_settings(`key`,value) VALUES (?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)', [KEY, JSON.stringify(out)]);
    } else await conn.execute('DELETE FROM platform_settings WHERE `key`=?', [KEY]);
    await conn.execute(used.length ? `DELETE FROM platform_media WHERE id NOT IN (${used.map(() => '?').join(',')})` : 'DELETE FROM platform_media', used);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  forgetMemo(KEY);
}
