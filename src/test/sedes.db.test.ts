// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Needs a throwaway database: TEST_MYSQL_URL=mysql://… npx vitest run sedes. Skipped without it. */
const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/") }));

describe.skipIf(!url)("sedes y restaurantes separados", () => {
  const A = randomUUID(), B = randomUUID(), user = randomUUID();
  const actor = { id: user, email: "x", role: "owner" as const };
  type Mods = { t: typeof import("@/lib/tenant.server"); pos: typeof import("@/lib/pos.server"); mesas: typeof import("@/lib/mesas.server"); db: typeof import("@/lib/db.server") };
  let m: Mods, one: number, two: number;
  const orders: Record<string, string> = {};
  const list = [{ id: A, name: "Centro" }, { id: B, name: "Norte" }];
  const as = <T,>(tenant: number, branch: string | null, fn: () => Promise<T>) =>
    m.t.withRequest({ ip: "", nonce: "", tenant: { id: tenant, slug: "x", name: "x", country: "CO", currency: "COP", lang: "es", template: "brasa", status: "active", demo: false }, scope: { id: branch, many: true, fixed: !!branch, list } }, fn);
  const order = async (tenant: number, branch: string | null, code: string) => {
    const id = randomUUID();
    await as(tenant, null, () => m.pos.run(m.db.database(), `INSERT INTO orders(tenant_id,branch_id,id,client_token,code,customer_name,customer_phone,delivery,table_number,address,payment,cash_with,notes,status,total,created_at,updated_at,wa_received_at)
      VALUES ({T},?,?,?,?,'Ana','3001234567','recoger','','','Efectivo','','','confirmed',20000,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`, [branch, id, randomUUID(), code]));
    return id;
  };
  beforeAll(async () => {
    m = { t: await import("@/lib/tenant.server"), pos: await import("@/lib/pos.server"), mesas: await import("@/lib/mesas.server"), db: await import("@/lib/db.server") };
    const db = m.db.database();
    const mk = async (slug: string) => (await m.pos.run(db, "INSERT INTO tenants(slug,name) VALUES (?,?)", [slug, slug])).insertId;
    one = await mk(`t-${A.slice(0, 8)}`); two = await mk(`t-${B.slice(0, 8)}`);
    for (const t of [one, two]) await as(t, null, () => m.pos.setModules({ caja: true, cocina: true, domicilios: true, mesero: true, facturacion: false, ar: false, pagos: false }));
    orders["a"] = await order(one, A, "MY-0001"); orders["b"] = await order(one, B, "MY-0002"); orders["other"] = await order(two, null, "MY-0001");
  });
  afterAll(async () => { const db = m.db.database(); await db.execute("DELETE FROM tenants WHERE id IN (?,?)", [one, two]); await db.end(); });

  it("cada sede ve solo sus pedidos y la vista «Todas» los reúne", async () => {
    expect((await as(one, A, m.pos.queue)).orders.map((o) => o.id)).toEqual([orders["a"]]);
    expect((await as(one, B, m.pos.queue)).orders.map((o) => o.id)).toEqual([orders["b"]]);
    expect((await as(one, null, m.pos.queue)).orders).toHaveLength(2);
  });
  it("no deja tocar un pedido de otra sede ni de otro restaurante", async () => {
    await expect(as(one, A, () => m.pos.sendKitchen(orders["b"]!))).rejects.toThrow("No se encontró");
    await expect(as(one, A, () => m.pos.cancelOrder(orders["b"]!, "x"))).rejects.toThrow("No se encontró");
    await expect(as(one, A, () => m.pos.receive("2"))).rejects.toThrow("sede Norte");
    await expect(as(one, null, () => m.pos.sendKitchen(orders["other"]!))).rejects.toThrow("No se encontró");
    await expect(as(two, null, () => m.pos.cancelOrder(orders["a"]!, "x"))).rejects.toThrow("No se encontró");
  });
  it("cada sede tiene su caja y su cuadre", async () => {
    await expect(as(one, null, () => m.pos.startSession(actor, 0))).rejects.toThrow("Elige arriba la sede");
    await as(one, A, () => m.pos.startSession(actor, 100000));
    expect((await as(one, B, m.pos.queue)).session).toBeNull();
    await as(one, B, () => m.pos.startSession(actor, 50000));
    await as(one, A, () => m.pos.charge(actor, orders["a"]!, 0, [{ method: "efectivo", amount: 20000 }]));
    expect((await as(one, A, m.pos.queue)).summary?.expectedCash).toBe(120000);
    expect((await as(one, B, m.pos.queue)).summary?.expectedCash).toBe(50000);
  });
  it("la mesa 1 puede estar abierta en las dos sedes", async () => {
    const a = await as(one, A, () => m.mesas.openTab(actor, "1", 2)), b = await as(one, B, () => m.mesas.openTab(actor, "1", 3));
    expect(a.id).not.toBe(b.id);
    expect((await as(one, A, m.mesas.board)).tabs.map((t) => t.id)).toEqual([a.id]);
    await expect(as(one, A, () => m.mesas.openTab(actor, "1", 2))).rejects.toThrow("ya tiene una cuenta abierta");
    await expect(as(one, A, () => m.mesas.releaseTab(b.id))).rejects.toThrow("No se encontró");
    await expect(as(one, null, m.mesas.board)).rejects.toThrow("Elige arriba la sede");
  });
});
