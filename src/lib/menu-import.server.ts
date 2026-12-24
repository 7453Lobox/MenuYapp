import { randomBytes } from 'node:crypto';
import { sizesGroup, type ScanDish } from './ai';
import { rows } from './db.server';
import { saveCategory, saveItem } from './menu.server';
import { categorySchema, itemSchema } from './menu';

type Conn = Parameters<typeof rows>[0];
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const id = (kind: string) => `${kind}-${randomBytes(5).toString('hex')}`;
/** Adds the reviewed dishes after the existing ones. A category with the same name is reused. Dishes without price stay hidden. */
export async function addDishes(conn: Conn, dishes: ScanDish[]): Promise<number> {
  const cats = await rows<{ id: string; name: string; sort: number }>(conn, 'SELECT id,name,sort FROM categories WHERE tenant_id={T} FOR UPDATE');
  const [last] = await rows<{ n: number | null }>(conn, 'SELECT MAX(sort) AS n FROM menu_items WHERE tenant_id={T}');
  const known = new Map(cats.map((c) => [norm(c.name), c.id]));
  let at = Math.max(0, ...cats.map((c) => Number(c.sort))), sort = Number(last?.n ?? 0);
  for (const d of dishes) {
    let cat = known.get(norm(d.category));
    if (!cat) { cat = id('cat'); known.set(norm(d.category), cat); await saveCategory(conn, categorySchema.parse({ id: cat, name: d.category, visible: true, sort: (at += 10) })); }
    const price = d.sizes.length > 1 ? Math.min(...d.sizes.map((s) => s.price)) : d.price;
    await saveItem(conn, itemSchema.parse({ id: id('plato'), categoryId: cat, name: d.name, price, desc: d.desc || undefined, options: sizesGroup(d.sizes), visible: price > 0, soldOut: false, sort: Math.min(1_000_000, (sort += 10)) }));
  }
  return dishes.length;
}
