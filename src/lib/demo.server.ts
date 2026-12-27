import { randomUUID } from 'node:crypto';
import { database, rows } from './db.server';
import type { PoolConnection } from 'mysql2/promise';
import { demoOrders, type DemoOrder } from './demo-data';
import { publicMenu, type AdminMenu } from './menu';
import { readMenu } from './menu.server';

type Actor = { password_hash: string | null };

export async function demoStatus() {
  const [r] = await rows<{ demo: number; real: number }>(database(), 'SELECT COALESCE(SUM(is_demo=1),0) AS demo, COALESCE(SUM(is_demo=0),0) AS `real` FROM orders WHERE tenant_id={T}');
  return { demo: Number(r?.demo ?? 0), real: Number(r?.real ?? 0) };
}

const sql = (d: Date) => d.toISOString().slice(0, 23).replace('T', ' ');

/** Writes generated orders. `demo` marks the ones that must never count as real in the restaurant's figures. */
export async function insertOrders(conn: Pick<PoolConnection, 'execute'>, orders: DemoOrder[], demo: boolean) {
  for (let i = 0; i < orders.length; i += 100) {
    const chunk = orders.slice(i, i + 100).map((o) => ({ o, id: randomUUID() }));
    await conn.execute(
      `INSERT INTO orders (tenant_id,id,client_token,customer_name,customer_phone,delivery,table_number,address,payment,cash_with,notes,status,total,created_at,confirmed_at,updated_at,is_demo) VALUES ${chunk.map(() => '({T},?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').join(',')}`,
      chunk.flatMap(({ o, id }) => [id, randomUUID(), o.name, o.phone, o.delivery, o.table, o.address, o.payment, o.cashWith, '', o.status, o.total,
        sql(o.createdAt), o.status === 'confirmed' ? sql(new Date(o.createdAt.getTime() + 6 * 60_000)) : null, sql(o.createdAt), demo ? 1 : 0]),
    );
    const items = chunk.flatMap(({ o, id }) => o.lines.map((l) => ({ l, orderId: id })));
    for (let j = 0; j < items.length; j += 200) {
      const part = items.slice(j, j + 200);
      await conn.execute(
        `INSERT INTO order_items (id,order_id,item_id,category_id,name,unit_base_price,unit_cost,quantity,unit_addons_total,line_total,addons,note) VALUES ${part.map(() => "(?,?,?,?,?,?,?,?,?,?,?,'')").join(',')}`,
        part.flatMap(({ l, orderId }) => [randomUUID(), orderId, l.itemId, l.categoryId, l.name, l.unitBasePrice, l.unitCost, l.quantity, l.unitAddonsTotal, l.lineTotal, JSON.stringify(l.options)]),
      );
    }
  }
}

/** Replaces any previous sample orders with a fresh set covering the last `days` days. */
export async function seedDemo(days: number) {
  const db = database();
  const menu: AdminMenu = await readMenu(db);
  const orders = demoOrders(publicMenu(menu), { days, seed: Date.now() % 100000 });
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute('DELETE FROM orders WHERE tenant_id={T} AND is_demo=1');
    await insertOrders(conn, orders, true);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  return { created: orders.length };
}

export async function clearDemo() {
  const [r] = await database().execute('DELETE FROM orders WHERE tenant_id={T} AND is_demo=1') as unknown as [{ affectedRows: number }];
  return { deleted: r.affectedRows };
}

/** Erases every order of this restaurant, real ones included. Needs the SuperAdmin's own password (2FA comes later). */
export async function clearAll(actor: Actor, password: string) {
  const bcrypt = await import('bcryptjs');
  if (!actor.password_hash || !(await bcrypt.compare(password, actor.password_hash))) throw new Error('Contraseña incorrecta');
  const [r] = await database().execute('DELETE FROM orders WHERE tenant_id={T}') as unknown as [{ affectedRows: number }];
  return { deleted: r.affectedRows };
}
