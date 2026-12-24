/**
 * Checks dish lines against the live menu (prices, options, sold out).
 * Shared by the public order (cart) and the waiter's rounds, so both follow the same rules.
 */
import type { z } from "zod";
import type { Pool, PoolConnection } from "mysql2/promise";
import { extrasTotal, lineKey, lineName, type lineSchema } from "./order";
import { basePrice, pickOptions, sizeGroup, type Picked } from "./menu";
import { readMenu } from "./menu.server";

export type LineInput = z.infer<typeof lineSchema>;
export type NormalizedLine = {
  itemId: string; categoryId: string; name: string; unitBasePrice: number; unitCost: number | null; quantity: number;
  unitAddonsTotal: number; lineTotal: number; options: Picked[]; note: string; key: string;
};

/** Validates every line with the live menu. Messages reach the customer or the waiter as written. */
export async function validateLines(db: Pool | PoolConnection, lines: LineInput[]): Promise<{ ok: true; lines: NormalizedLine[]; total: number } | { ok: false; error: string; changed?: boolean }> {
  const menu = await readMenu(db);
  const cats = new Set(menu.categories.filter((c) => c.visible).map((c) => c.id));
  const catalog = new Map(menu.items.filter((i) => i.visible && cats.has(i.categoryId)).map((i) => [i.id, i]));
  const out: NormalizedLine[] = [];
  let total = 0, units = 0;
  for (const line of lines) {
    units += line.qty;
    if (units > 200) return { ok: false, error: "El pedido supera el máximo de 200 unidades" };
    const item = catalog.get(line.itemId);
    if (!item) return { ok: false, changed: true, error: `${line.name || "Un plato"} ya no está disponible. Quítalo del pedido para continuar.` };
    if (item.soldOut) return { ok: false, changed: true, error: `${item.name} se agotó. Quítalo del pedido para continuar.` };
    const p = pickOptions(item, line.options);
    if (!p.ok) return { ok: false, changed: true, error: p.error };
    const base = basePrice(item, p.picked), extras = extrasTotal(p.picked);
    // The price is always ours; the browser's only tells whether the customer saw the current one.
    if (line.basePrice !== base || extrasTotal(line.options) !== extras) return { ok: false, changed: true, error: `El precio de ${item.name} cambió. Revisa tu pedido y envíalo de nuevo.` };
    const size = p.picked.find((x) => x.size), choice = size && sizeGroup(item)?.choices.find((c) => c.id === size.id);
    const lineTotal = (base + extras) * line.qty;
    total += lineTotal;
    out.push({
      // Each size is its own dish for sales stats and menu engineering.
      itemId: size ? `${item.id}@${size.id}` : item.id, categoryId: item.categoryId, name: lineName({ name: item.name, options: p.picked }).slice(0, 120),
      unitBasePrice: base, unitCost: (size ? choice?.cost : item.cost) ?? null, quantity: line.qty, unitAddonsTotal: extras, lineTotal,
      options: p.picked.filter((x) => !x.size), note: line.note.trim(), key: lineKey(item.id, p.picked, line.note),
    });
  }
  return { ok: true, lines: out, total };
}

/** Inserts the validated lines of one order (inside the caller's transaction). */
export async function insertLines(conn: PoolConnection, orderId: string, lines: NormalizedLine[], uuid: () => string) {
  if (!lines.length) return;
  await conn.execute(`INSERT INTO order_items (id,order_id,item_id,category_id,name,unit_base_price,unit_cost,quantity,unit_addons_total,line_total,addons,note)
    VALUES ${lines.map(() => "(?,?,?,?,?,?,?,?,?,?,?,?)").join(",")}`,
  lines.flatMap((l) => [uuid(), orderId, l.itemId, l.categoryId, l.name, l.unitBasePrice, l.unitCost, l.quantity, l.unitAddonsTotal, l.lineTotal, JSON.stringify(l.options), l.note]));
}
