// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** «Empezar en cero» erases every restaurant's work, so this only runs on a database made for it: its name must end in _zero. */
const url = process.env["TEST_ZERO_URL"], ok = !!url && /_zero$/.test(url);
if (ok) process.env["MYSQL_URL"] = url;
process.env["FE_SECRET_KEY"] ||= "x".repeat(40); process.env["APP_ORIGIN"] = "https://app.test";
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/"), getRequestHeader: () => undefined }));

describe.skipIf(!ok)("datos de prueba y empezar en cero", () => {
  const me = randomUUID(), other = randomUUID(), slug = `z-${me.slice(0, 8)}`, keep = `k-${me.slice(0, 8)}`; let hash = "";
  let m: typeof import("@/lib/platform-test.server"), t: typeof import("@/lib/tenant.server"), db: typeof import("@/lib/db.server");
  const all = <T,>(fn: () => Promise<T>) => t.withRequest({ ip: "", nonce: "", tenant: null }, fn), n = async (q: string) => Number((await db.rows<{ n: number }>(db.database(), `/*all-tenants*/ SELECT COUNT(*) AS n FROM ${q}`))[0]!.n);
  const zero = (o: object = {}) => all(() => m.zero({ id: me, password_hash: hash }, { password: "Clave#2026", code: "", what: { orders: true, payments: true, visits: true, slugs: [slug] }, ...o }));
  beforeAll(async () => {
    m = await import("@/lib/platform-test.server"); t = await import("@/lib/tenant.server"); db = await import("@/lib/db.server"); hash = await (await import("bcryptjs")).hash("Clave#2026", 4);
    const d = db.database();
    for (const [id, sa] of [[me, 1], [other, 0]] as const) await d.execute("INSERT INTO accounts(id,email,password_hash,is_superadmin) VALUES (?,?,?,?)", [id, `${id}@example.com`, hash, sa]);
    for (const s of [slug, keep]) { await d.execute("INSERT INTO tenants(slug,name) VALUES (?,?)", [s, s]); await all(async () => { const x = (await t.findTenant(s))!; await t.withTenant(x, async () => { await d.execute("INSERT INTO orders(tenant_id,id,client_token,customer_name,customer_phone,payment,delivery,status,total,created_at) VALUES ({T},UUID(),UUID(),'Ana','3000000000','efectivo','recoger','confirmed',1000,UTC_TIMESTAMP())"); await d.execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'marca_prueba','1')"); }); }); }
    await d.execute("/*all-tenants*/ INSERT INTO user_roles(tenant_id,user_id,role) SELECT id,?,'owner' FROM tenants WHERE slug=?", [other, slug]);
  }, 60_000);
  afterAll(async () => { await db.database().execute("DELETE FROM tenants WHERE slug IN (?,?)", [slug, keep]); await db.database().execute("DELETE FROM accounts WHERE id IN (?,?)", [me, other]); await db.database().end(); });

  it("carga ejemplos marcados y al borrarlos no toca nada real", async () => {
    const was = [await n("tenants"), await n("orders"), await n("payments"), await n("visits"), await n("leads"), await n("accounts")];
    await all(() => m.seed(me)); const s = await all(() => m.status(me)); expect(s.test.restaurants).toBeGreaterThan(20); expect(s.test.orders).toBeGreaterThan(3000); expect(s.test.payments).toBeGreaterThan(60); expect(await n("payments WHERE status='pending'")).toBeGreaterThan(1);
    const b = await all(async () => (await import("@/lib/board.server")).board("America/Bogota", "month")); expect(b.sample).toBe(true); expect(b.month.got).toBeGreaterThan(0); expect(b.plans.reduce((x, p) => x + p.n, 0)).toBe(b.clients); expect(b.orders.length).toBeGreaterThan(0);
    await all(() => m.clear(me)); expect([await n("tenants"), await n("orders"), await n("payments"), await n("visits"), await n("leads"), await n("accounts")]).toEqual(was);
  }, 60_000);
  it("no empieza en cero sin la contraseña ni sin copia de hoy", async () => {
    await db.database().execute("DELETE FROM platform_settings WHERE `key`='backup_last'"); const was = await n("orders");
    await expect(zero({ password: "otra" })).rejects.toThrow("contraseña"); await expect(zero()).rejects.toThrow("copia de seguridad"); expect(await n("orders")).toBe(was);
  });
  it("deja en cero lo elegido y conserva lo demás", async () => {
    await db.database().execute("INSERT INTO platform_settings(`key`,value) VALUES ('backup_last',?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [JSON.stringify({ at: new Date().toISOString(), ok: true, size: 1, cloud: "off" })]);
    const demos = await n("tenants WHERE is_demo=1"); await zero();
    expect(await n("orders")).toBe(0); expect(await n("payments")).toBe(0); expect(await n(`tenants WHERE slug='${slug}'`)).toBe(0); expect(await n(`tenants WHERE slug='${keep}'`)).toBe(1); expect(await n("tenants WHERE is_demo=1")).toBe(demos);
    expect(await n(`accounts WHERE id='${other}'`)).toBe(0); expect(await n(`accounts WHERE id='${me}'`)).toBe(1); expect(await n("site_settings WHERE `key`='marca_prueba'")).toBe(1); expect(await n("audit_log WHERE action='platform.zero'")).toBeGreaterThan(0);
  });
});
