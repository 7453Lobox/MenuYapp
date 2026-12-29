import { createHash } from 'node:crypto';
import type { z } from 'zod';
import { database, rows } from './db.server';
import type { AdminCategory, AdminItem, AdminMenu, categorySchema, itemSchema } from './menu';
import { tenantId } from './tenant.server';

type Conn = Parameters<typeof rows>[0];
const json = <T>(v: unknown, d: T): T => { if (v == null) return d; if (typeof v !== 'string') return v as T; try { return JSON.parse(v) as T; } catch { return d; } };
const opt = (v: unknown) => (v == null || v === '' ? undefined : String(v));

export async function readMenu(conn: Conn = database()): Promise<AdminMenu> {
  const cats = await rows<Record<string, unknown>>(conn, 'SELECT id,name,note,img,visible,sort,i18n FROM categories WHERE tenant_id={T} ORDER BY sort,name');
  const list = await rows<Record<string, unknown>>(conn, `SELECT m.id,m.category_id,m.name,m.price,m.cost,m.description,m.tag,m.serves,m.img,m.options,m.model,m.i18n,m.visible,m.sort,COALESCE(s.sold_out,m.sold_out) AS out_now
    FROM menu_items m LEFT JOIN menu_stock s ON s.tenant_id=m.tenant_id AND s.item_id=m.id WHERE m.tenant_id={T} ORDER BY m.sort,m.name`);
  return {
    categories: cats.map((c): AdminCategory => ({ id: String(c['id']), name: String(c['name']), note: opt(c['note']), img: opt(c['img']), visible: !!c['visible'], sort: Number(c['sort']), i18n: json(c['i18n'], undefined) })),
    items: list.map((r): AdminItem => ({
      id: String(r['id']), categoryId: String(r['category_id']), name: String(r['name']), price: Number(r['price']), cost: r['cost'] == null ? undefined : Number(r['cost']),
      desc: opt(r['description']), tag: opt(r['tag']), serves: opt(r['serves']), img: opt(r['img']), options: json(r['options'], []), model: json(r['model'], undefined), i18n: json(r['i18n'], undefined),
      visible: !!r['visible'], soldOut: !!r['out_now'], sort: Number(r['sort']),
    })),
  };
}

const SIGN: [RegExp, string][] = [[/^ffd8ff/, 'image/jpeg'], [/^89504e47/, 'image/png'], [/^52494646.{8}57454250/, 'image/webp']];
/** Saves an uploaded photo and returns its address. The content decides the type, never what the browser says. */
export async function storeImage(conn: Conn, v: string): Promise<string> {
  if (!v.startsWith('data:')) return v;
  const { type, body } = imageBody(v);
  return storeMedia(conn, type, body);
}
export function imageBody(v: string): { type: string; body: Buffer } {
  const body = Buffer.from(v.slice(v.indexOf(',') + 1), 'base64');
  const type = SIGN.find(([re]) => re.test(body.subarray(0, 12).toString('hex')))?.[1];
  if (!type) throw new Error('La foto no es válida. Usa JPG, PNG o WEBP.');
  return { type, body };
}
/** Room for photos and 3D models of one restaurant. */
const QUOTA = 400 * 1024 * 1024;
export async function storeMedia(conn: Conn, type: string, body: Buffer): Promise<string> {
  const id = createHash('sha256').update(body).digest('hex').slice(0, 24);
  const [used] = await rows<{ n: number }>(conn, 'SELECT COALESCE(SUM(size),0) AS n FROM media WHERE tenant_id={T}');
  if (Number(used?.n ?? 0) + body.length > QUOTA) throw new Error('Se llenó el espacio de fotos y modelos. Escríbenos para ampliarlo.');
  await conn.execute('INSERT IGNORE INTO media(tenant_id,id,type,bytes,size) VALUES ({T},?,?,?,?)', [id, type, body as unknown as string, body.length]);
  return `/api/media/${tenantId()}/${id}`;
}

export async function saveItem(conn: Conn, d: z.infer<typeof itemSchema>) {
  const [cat] = await rows(conn, 'SELECT id FROM categories WHERE tenant_id={T} AND id=?', [d.categoryId]);
  if (!cat) throw new Error('Elige una categoría');
  const [n] = await rows<{ n: number }>(conn, 'SELECT COUNT(*) AS n FROM menu_items WHERE tenant_id={T} AND id<>?', [d.id]);
  if (Number(n?.n ?? 0) >= 1000) throw new Error('La carta llegó al máximo de 1.000 platos');
  if (d.model) {
    // A dish that already had its model can always be saved, even when the allowance was lowered.
    const [had] = await rows(conn, 'SELECT id FROM menu_items WHERE tenant_id={T} AND id=? AND model IS NOT NULL', [d.id]);
    if (!had) {
      const [m] = await rows<{ n: number }>(conn, 'SELECT COUNT(*) AS n FROM menu_items WHERE tenant_id={T} AND model IS NOT NULL');
      const { arDishes } = await (await import('./billing.server')).readPricing(conn);
      if (Number(m?.n ?? 0) >= arDishes) throw new Error(`Tu plan incluye ${arDishes} platos en 3D y ya los usaste. Quita el modelo de otro plato o escríbenos para ampliarlo.`);
    }
  }
  const img = d.img ? await storeImage(conn, d.img) : null;
  await conn.execute(`INSERT INTO menu_items(tenant_id,id,category_id,name,price,cost,description,tag,serves,img,options,model,i18n,visible,sold_out,sort) VALUES ({T},?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE category_id=VALUES(category_id),name=VALUES(name),price=VALUES(price),cost=VALUES(cost),description=VALUES(description),tag=VALUES(tag),serves=VALUES(serves),img=VALUES(img),options=VALUES(options),model=VALUES(model),i18n=VALUES(i18n),visible=VALUES(visible),sold_out=VALUES(sold_out),sort=VALUES(sort)`,
    [d.id, d.categoryId, d.name, d.price, d.cost ?? null, d.desc || null, d.tag || null, d.serves || null, img, JSON.stringify(d.options), d.model ? JSON.stringify(d.model) : null, d.i18n ? JSON.stringify(d.i18n) : null, d.visible, d.soldOut, d.sort]);
  await setSoldOut(conn, d.id, d.soldOut);
}
export const setSoldOut = (conn: Conn, id: string, out: boolean) => conn.execute('INSERT INTO menu_stock(tenant_id,item_id,sold_out) VALUES ({T},?,?) ON DUPLICATE KEY UPDATE sold_out=VALUES(sold_out)', [id, out]);
export async function removeItem(conn: Conn, id: string) {
  await conn.execute('DELETE FROM menu_items WHERE tenant_id={T} AND id=?', [id]);
  await conn.execute('DELETE FROM menu_stock WHERE tenant_id={T} AND item_id=?', [id]);
}
export async function saveCategory(conn: Conn, d: z.infer<typeof categorySchema>) {
  const [n] = await rows<{ n: number }>(conn, 'SELECT COUNT(*) AS n FROM categories WHERE tenant_id={T} AND id<>?', [d.id]);
  if (Number(n?.n ?? 0) >= 60) throw new Error('La carta llegó al máximo de 60 categorías');
  const img = d.img ? await storeImage(conn, d.img) : null;
  await conn.execute(`INSERT INTO categories(tenant_id,id,name,note,img,visible,sort,i18n) VALUES ({T},?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE name=VALUES(name),note=VALUES(note),img=VALUES(img),visible=VALUES(visible),sort=VALUES(sort),i18n=VALUES(i18n)`, [d.id, d.name, d.note || null, img, d.visible, d.sort, d.i18n ? JSON.stringify(d.i18n) : null]);
}
export async function removeCategory(conn: Conn, id: string) {
  const [n] = await rows<{ n: number }>(conn, 'SELECT COUNT(*) AS n FROM menu_items WHERE tenant_id={T} AND category_id=?', [id]);
  if (Number(n?.n ?? 0)) throw new Error('Mueve o elimina primero los platos de esta categoría');
  await conn.execute('DELETE FROM categories WHERE tenant_id={T} AND id=?', [id]);
}
