// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Needs a throwaway database, like sedes.db.test.ts. */
const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/") }));

describe.skipIf(!url)("un pedido nunca se pierde", () => {
  const rider = randomUUID(), owner = { id: randomUUID(), email: "d", role: "owner" as const }, cook = { id: randomUUID(), email: "c", role: "cocina" as const }, courier = { id: rider, email: "r", role: "domiciliario" as const };
  let t: typeof import("@/lib/tenant.server"), pos: typeof import("@/lib/pos.server"), db: typeof import("@/lib/db.server"), one: number;
  const as = <T,>(fn: () => Promise<T>) => t.withRequest({ ip: "", nonce: "", tenant: { id: one, slug: "x", name: "x", country: "CO", currency: "COP", lang: "es", template: "brasa", status: "active", demo: false }, scope: { id: null, many: false, fixed: false, list: [] } }, fn);
  const order = async (code: string, ago: string) => {
    const id = randomUUID();
    await as(() => pos.run(db.database(), `INSERT INTO orders(tenant_id,id,client_token,code,customer_name,customer_phone,delivery,table_number,address,payment,cash_with,notes,status,source,total,created_at,updated_at)
      VALUES ({T},?,?,?,'Ana','3001234567','domicilio','','Calle 1','Efectivo','','','pending','web',20000,UTC_TIMESTAMP(3)-INTERVAL ${ago},UTC_TIMESTAMP(3))`, [id, randomUUID(), code]));
    return id;
  };
  const incoming = async () => (await as(pos.incoming)).orders.map((o) => o.code);
  beforeAll(async () => {
    [t, pos, db] = await Promise.all([import("@/lib/tenant.server"), import("@/lib/pos.server"), import("@/lib/db.server")]);
    const slug = `f-${rider.slice(0, 8)}`;
    one = (await pos.run(db.database(), "INSERT INTO tenants(slug,name) VALUES (?,?)", [slug, slug])).insertId;
    await pos.run(db.database(), "INSERT INTO accounts(id,email) VALUES (?,?)", [rider, `${rider}@x.test`]);
    await as(() => pos.setModules({ caja: true, cocina: true, domicilios: true, mesero: false, facturacion: false, ar: false, pagos: false }));
    await as(() => pos.run(db.database(), "INSERT INTO user_roles(tenant_id,user_id,role) VALUES ({T},?,'domiciliario')", [rider]));
  });
  afterAll(async () => { const d = db.database(); await d.execute("DELETE FROM tenants WHERE id=?", [one]); await d.execute("DELETE FROM accounts WHERE id=?", [rider]); await d.end(); });

  it("sin respuesta sigue a la vista días después, y sale solo al aceptarlo o cancelarlo", async () => {
    const old = await order("MY-0001", "5 DAY"), now = await order("MY-0002", "1 MINUTE");
    expect(await incoming()).toEqual(expect.arrayContaining(["MY-0001", "MY-0002"]));
    await as(() => pos.cancelOrder(old, "prueba"));
    expect(await incoming()).toEqual(["MY-0002"]);
    await as(() => pos.receive("MY-0002"));
    expect(await incoming()).toEqual([]);
    expect((await as(pos.queue)).orders.map((o) => o.id)).toContain(now);
  });
  it("recorre los cinco estados y el domiciliario cierra la entrega", async () => {
    const id = await order("MY-0003", "1 MINUTE"), on = async () => (await as(pos.kitchenBoard)).orders.some((o) => o.id === id);
    await as(() => pos.receive("MY-0003")); await as(() => pos.sendKitchen(id));
    expect(await on()).toBe(true);
    await as(() => pos.setKitchen(cook, id, "preparing"));
    expect((await as(() => pos.assignCourier(id, rider))).dispatchedAt).toBeNull();
    await expect(as(() => pos.leave(courier, id))).rejects.toThrow("preparando");
    await as(() => pos.setKitchen(cook, id, "done"));
    expect((await as(() => pos.leave(courier, id))).dispatchedAt).not.toBeNull();
    await expect(as(() => pos.leave(owner, id))).rejects.toThrow("no está asignado");
    await expect(as(() => pos.setKitchen(cook, id, "delivered"))).rejects.toThrow();
    const end = await as(() => pos.setKitchen(owner, id, "delivered"));
    expect(end.deliveredAt).not.toBeNull();
    expect(await on()).toBe(true);
  });
});
