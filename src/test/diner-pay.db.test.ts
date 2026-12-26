// @vitest-environment node
import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
process.env["FE_SECRET_KEY"] ||= "x".repeat(40); process.env["APP_ORIGIN"] = "https://app.test";
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/") }));

describe.skipIf(!url)("cobro en línea con el Wompi del restaurante", () => {
  const slug = `p-${randomUUID().slice(0, 8)}`, other = `q-${randomUUID().slice(0, 8)}`, keys = { pub: "pub_test_abcdefghij1234", integrity: "test_integrity_abcdefghij", events: "test_events_abcdefghij12" };
  let t: typeof import("@/lib/tenant.server"), m: typeof import("@/lib/diner-pay.server"), pos: typeof import("@/lib/pos.server"), db: typeof import("@/lib/db.server"), post: (slug: string, body: unknown) => Promise<Response>;
  const real = { ref: "", cents: 0 };
  const as = async <T,>(s: string, fn: () => Promise<T>) => { const x = await t.findTenant(s); return t.withRequest({ ip: "", nonce: "", tenant: x }, fn); };
  const order = async (payment: string) => { const id = randomUUID(), token = randomUUID();
    await as(slug, () => pos.run(db.database(), "INSERT INTO orders(tenant_id,id,client_token,code,customer_name,customer_phone,delivery,payment,status,total,tip,created_at) VALUES ({T},?,?,?,'Ana','3001234567','recoger',?,'pending',20000,1000,UTC_TIMESTAMP(3))", [id, token, id.slice(0, 8), payment])); return { id, token }; };
  const event = (ref: string, cents: number, secret = keys.events, id = `tx-${ref.slice(-6)}`) => { const ts = 1700000000, tx = { id, reference: ref, status: "APPROVED", amount_in_cents: cents, currency: "COP" };
    return { event: "transaction.updated", timestamp: ts, data: { transaction: tx }, signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum: createHash("sha256").update(`${id}APPROVED${cents}${ts}${secret}`).digest("hex") } }; };
  beforeAll(async () => {
    t = await import("@/lib/tenant.server"); m = await import("@/lib/diner-pay.server"); pos = await import("@/lib/pos.server"); db = await import("@/lib/db.server");
    const r = (await import("@/routes/api/public/cobro.$slug")).Route as unknown as { options: { server: { handlers: { POST: (x: { request: Request; params: { slug: string } }) => Promise<Response> } } } };
    post = (s, body) => t.withRequest({ ip: "1.1.1.1", nonce: "", tenant: null }, () => r.options.server.handlers.POST({ request: new Request("https://app.test/x", { method: "POST", body: JSON.stringify(body) }), params: { slug: s } }));
    for (const s of [slug, other]) await pos.run(db.database(), "INSERT INTO tenants(slug,name) VALUES (?,?)", [s, s]);
    await as(slug, async () => { await pos.setModules({ caja: false, cocina: false, domicilios: false, mesero: false, facturacion: false, ar: false, pagos: true }); await m.saveWompiKeys(keys);
      await m.saveDinerPay((await import("@/lib/diner-pay")).normalizeDinerPay({ enlinea: { on: true }, breb: { on: true, number: "@brasa", holder: "Ana" } })); });
    vi.stubGlobal("fetch", async (u: string) => Response.json({ data: { id: String(u).split("/").pop(), reference: real.ref, status: "APPROVED", amount_in_cents: real.cents, currency: "COP" } }));
  });
  afterAll(async () => { vi.unstubAllGlobals(); await db.database().execute("DELETE FROM tenants WHERE slug IN (?,?)", [slug, other]); await db.database().end(); });

  it("las claves quedan cifradas y la carta pública no trae cuentas", async () => {
    const [r] = await as(slug, () => pos.q<{ value: string }>(db.database(), "SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='diner_wompi'"));
    expect(r!.value).not.toContain("abcdefghij");
    const p = await as(slug, pos.publicPos); expect(p.pay).toEqual(["Bre-B", "Pago en línea"]); expect(JSON.stringify(p)).not.toContain("@brasa");
  });
  it("solo quien hizo el pedido ve cómo pagarlo, y otro restaurante no", async () => {
    const o = await order("Bre-B"), p = await as(slug, () => m.payInfo(o.token));
    expect(p).toMatchObject({ kind: "account", total: 21000, paid: false }); expect(p!.lines.map((l) => l.value)).toEqual(["@brasa", "Ana"]);
    expect(await as(slug, () => m.payInfo(randomUUID()))).toBeNull(); expect(await as(other, () => m.payInfo(o.token))).toBeNull();
  });
  it("marca pagado solo con firma, valor y referencia correctos, y una sola vez", async () => {
    const o = await order("Pago en línea"), p = await as(slug, () => m.payInfo(o.token)), q = new URL(p!.url).searchParams, ref = q.get("reference")!;
    expect(q.get("amount-in-cents")).toBe("2100000");
    expect(q.get("signature:integrity")).toBe(createHash("sha256").update(`${ref}2100000COP${keys.integrity}`).digest("hex"));
    const paid = async (tk = o.token) => (await as(slug, () => m.payInfo(tk)))!.paid;
    Object.assign(real, { ref, cents: 2100000 });
    expect((await post(slug, event(ref, 2100000, "otra"))).status).toBe(401);
    expect((await post(other, event(ref, 2100000))).status).toBe(503);
    expect((await post("no-existe", event(ref, 2100000))).status).toBe(404);
    real.cents = 100; expect((await post(slug, event(ref, 100))).status).toBe(400); expect(await paid()).toBe(false);
    real.cents = 2100000;
    // A real event whose reference was swapped pays the order Wompi says, never the other one.
    const victim = await order("Pago en línea"), fake = { ...event(ref, 2100000) }; fake.data = { transaction: { ...fake.data.transaction, reference: `PED-${victim.id}-abc` } };
    expect((await post(slug, fake)).status).toBe(200); expect(await paid(victim.token)).toBe(false); expect(await paid()).toBe(true);
    expect((await post(slug, event(ref, 2100000, keys.events, "tx-2"))).status).toBe(200);
    const [x] = await as(slug, () => pos.loadOrders(db.database(), "o.id=?", [o.id])); expect(x!.online!.ref).toBe(`tx-${ref.slice(-6)}`);
  });
  it("un pedido de mesa pagado en línea no se suma a la cuenta, y en la cuenta no se paga aparte", async () => {
    const o = await order("Pago en línea"), two = await order("Bre-B"), mesas = await import("@/lib/mesas.server"), db0 = db.database(), actor = { id: null, email: "Caja", role: "admin" } as never;
    const mods = (on: boolean) => as(slug, () => pos.setModules({ caja: on, cocina: false, domicilios: false, mesero: on, facturacion: false, ar: false, pagos: true }));
    await mods(true);
    await as(slug, () => pos.run(db0, "UPDATE orders SET delivery='mesa',table_number='1',wa_received_at=UTC_TIMESTAMP(3),status='confirmed' WHERE tenant_id={T} AND id IN (?,?)", [o.id, two.id]));
    await as(slug, () => pos.run(db0, "UPDATE orders SET online_paid_at=UTC_TIMESTAMP(3) WHERE tenant_id={T} AND id=?", [o.id]));
    await as(slug, () => mesas.openTab(actor, "1", 2));
    await expect(as(slug, () => mesas.attachToTab(o.id))).rejects.toThrow("ya pagó este pedido en línea");
    expect(await as(slug, () => m.payInfo(two.token))).not.toBeNull();
    await as(slug, () => mesas.attachToTab(two.id)); expect(await as(slug, () => m.payInfo(two.token))).toBeNull();
    await mods(false);
  });
  it("al apagar el módulo dejan de verse las cuentas", async () => {
    const o = await order("Bre-B");
    await as(slug, () => pos.setModules({ caja: false, cocina: false, domicilios: false, mesero: false, facturacion: false, ar: false, pagos: false }));
    expect(await as(slug, () => m.payInfo(o.token))).toBeNull(); expect((await as(slug, pos.publicPos)).pay).toEqual(["Efectivo", "Nequi", "Bancolombia", "Daviplata", "Tarjeta"]);
  });
});
