// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { compare, normalizeBaseline } from "@/lib/baseline";
import { DEFAULT_PRICING, normalizePricing, pricingDiff } from "@/lib/billing";
import { isBot, parseDevice } from "@/lib/device";
import { placeOf, sourceOf } from "@/lib/visits";

const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
process.env["FE_SECRET_KEY"] ??= Buffer.alloc(32, 7).toString("base64");
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/") }));

describe("equipo y origen de las visitas", () => {
  it("reconoce celulares, computadores y robots", () => {
    const a = parseDevice("Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36");
    expect(a.form).toBe("celular"); expect(a.device).toMatch(/Samsung|Galaxy|SM-A546/); expect(a.browser).toBe("Chrome");
    expect(parseDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36").form).toBe("computador");
    expect(isBot("Googlebot/2.1")).toBe(true); expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari")).toBe(false);
  });
  it("no guarda la dirección privada de un pedido ni cuenta el Súper Admin", () => {
    expect(placeOf("/superadmin?tab=mapa")).toBeNull();
    expect(placeOf("/r/lena/pedido/abc123")).toEqual({ kind: "menu", slug: "lena", path: "/r/lena/pedido" });
    expect(placeOf("/panel/lena")?.kind).toBe("panel"); expect(placeOf("/precios?x=1")).toEqual({ kind: "web", slug: null, path: "/precios" });
  });
  it("dice de dónde llegó", () => {
    expect(sourceOf("https://www.google.com/", "menuyapp.test", "Chrome")).toBe("Google"); expect(sourceOf("https://menuyapp.test/x", "menuyapp.test", "Chrome")).toBe("Directo o QR"); expect(sourceOf(undefined, "a", "Instagram")).toBe("Instagram");
  });
});
describe("antes y después", () => {
  const u = { days: 90, orders30: 300, sales30: 9_000_000, first: 100, firstSales: 3_000_000, firstDays: 30 };
  it("compara con el dato del restaurante", () => {
    const c = compare(normalizeBaseline({ orders: 200, ticket: 30000, commission: 25 }), u);
    expect(c.source).toBe("dato"); expect(c.orders).toBe(50); expect(c.saved).toBe(2_250_000);
  });
  it("no inventa nada cuando falta el dato", () => {
    expect(compare(null, u).source).toBe("inicio"); const c = compare(null, { ...u, days: 20 });
    expect(c).toMatchObject({ source: "falta", orders: null, before: null });
    expect(compare(normalizeBaseline({ orders: 200, ticket: 1 }), { ...u, days: 3 }).source).toBe("pronto");
  });
});
it("los platos en 3D incluidos se editan y quedan en el registro", () => {
  expect(normalizePricing(null).arDishes).toBe(10); const b = normalizePricing({ ...DEFAULT_PRICING, arDishes: 15 });
  expect(b.arDishes).toBe(15); expect(pricingDiff(DEFAULT_PRICING, b)).toEqual(["3D/AR · platos incluidos: 10 → 15"]);
});
describe("segundo paso", () => {
  it("el código sirve una vez y el de respaldo también", async () => {
    const t = await import("@/lib/totp.server"), s = t.newSecret(), now = Date.now(), code = t.codeAt(s, Math.floor(now / 30_000));
    expect(t.codeAt("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 1)).toBe("287082"); // RFC 6238
    expect(t.checkSecret("u", s, code, now)).toBe(true); expect(t.checkSecret("u", s, code, now)).toBe(false);
    const codes = t.newCodes(), saved = JSON.stringify(codes.map(t.codeHash)), r = t.findBackup(saved, codes[2]!.toLowerCase());
    expect(r?.left).toHaveLength(7); expect(t.findBackup(JSON.stringify(r!.left), codes[2]!)).toBeNull(); expect(t.findBackup(saved, "AAAAA-AAAAA")).toBeNull();
  });
});
describe.skipIf(!url)("con base de datos", () => {
  let id = 0, db: typeof import("@/lib/db.server"), T: typeof import("@/lib/tenant.server");
  const as = <R,>(fn: () => Promise<R>) => T.withRequest({ ip: "", nonce: "", tenant: { id, slug: "x", name: "x", country: "CO", currency: "COP", lang: "es", template: "brasa", status: "active", demo: false } }, fn);
  beforeAll(async () => {
    db = await import("@/lib/db.server"); T = await import("@/lib/tenant.server");
    const [r] = await db.database().execute("INSERT INTO tenants(slug,name,country,currency,lang,template) VALUES (?,'Prueba 3D','CO','COP','es','brasa')", [`p3d-${Date.now().toString(36)}`]) as unknown as [{ insertId: number }]; id = r.insertId;
    return async () => { await as(async () => { for (const t of ["menu_items", "categories"]) await db.database().execute(`DELETE FROM ${t} WHERE tenant_id={T}`); }); await db.database().execute("DELETE FROM tenants WHERE id=?", [id]); };
  });
  it("no deja pasar de los platos en 3D contratados", async () => {
    const m = await import("@/lib/menu.server"), { arDishes } = await (await import("@/lib/billing.server")).readPricing(), conn = await db.database().getConnection();
    const dish = (n: number) => ({ id: `d${n}`, categoryId: "c", name: `Plato ${n}`, price: 1000, visible: true, soldOut: false, sort: n, options: [], model: { glb: "/t/3d/hamburguesa.glb" } }) as unknown as Parameters<typeof m.saveItem>[1];
    try { await as(async () => {
      await m.saveCategory(conn, { id: "c", name: "C", visible: true, sort: 0 } as Parameters<typeof m.saveCategory>[1]);
      for (let n = 0; n < arDishes; n++) await m.saveItem(conn, dish(n));
      await expect(m.saveItem(conn, dish(99))).rejects.toThrow(/platos en 3D/); await m.saveItem(conn, dish(0));
    }); } finally { conn.release(); }
  });
  it("la clave temporal pide la contraseña del Súper Admin, cierra sesiones y vence", async () => {
    const { randomUUID } = await import("node:crypto"), bcrypt = (await import("bcryptjs")).default, c = await import("@/lib/control.server"), d = db.database(), me = randomUUID(), who = randomUUID(), hash = await bcrypt.hash("Clave#12345", 4);
    for (const [k, sa] of [[me, 1], [who, 0]] as const) await d.execute("INSERT INTO accounts(id,email,password_hash,is_superadmin) VALUES (?,?,?,?)", [k, `${k}@prueba.test`, hash, sa]);
    const actor = { id: me, password_hash: hash } as unknown as Parameters<typeof c.tempPassword>[0], read = async () => (await db.rows<{ password_hash: string; session_version: number; hours: number }>(d, "SELECT password_hash,session_version,TIMESTAMPDIFF(MINUTE,UTC_TIMESTAMP(),temp_until)/60 AS hours FROM accounts WHERE id=?", [who]))[0]!;
    try {
      await expect(c.tempPassword(actor, who, "otra")).rejects.toThrow(/no es correcta/); await expect(c.tempPassword(actor, me, "Clave#12345")).rejects.toThrow(/Mi cuenta/);
      const was = await read(), { key } = await c.tempPassword(actor, who, "Clave#12345"), now = await read();
      expect(key).toMatch(/^[A-Z][a-z]{4}-\d{4}-[a-z]{4}$/); expect(await bcrypt.compare(key, now.password_hash)).toBe(true); expect(Number(now.session_version)).toBe(Number(was.session_version) + 1); expect(Number(now.hours)).toBeGreaterThan(23.9); expect(Number(now.hours)).toBeLessThanOrEqual(24);
      expect(await db.rows(d, "SELECT 1 FROM audit_log WHERE detail LIKE ? OR ref LIKE ?", [`%${key}%`, `%${key}%`])).toHaveLength(0);
    } finally { await d.execute("DELETE FROM accounts WHERE id IN (?,?)", [me, who]); }
  });
  it("la bitácora se rompe si alguien la toca por fuera", async () => {
    const a = await import("@/lib/audit.server"), d = db.database();
    // The test database may have been sealed with another key.
    await d.execute("UPDATE audit_log SET seal_no=NULL,prev=NULL,hash=NULL"); await d.execute("DELETE FROM platform_settings WHERE `key`='audit_head'");
    expect((await a.verify()).ok).toBe(true);
    const [r] = await d.execute("INSERT INTO audit_log(action,detail,who) VALUES ('login','','Prueba')") as unknown as [{ insertId: number }];
    expect((await a.verify()).ok).toBe(true);
    // Something written while it is being checked is not an alteration.
    let on = true; const busy = (async () => { while (on) { await d.execute("INSERT INTO audit_log(action,detail,who) VALUES ('login','','Prueba')"); await a.seal(); } })();
    try { for (let i = 0; i < 60; i++) expect((await a.verify()).ok).toBe(true); } finally { on = false; await busy; }
    await d.execute("UPDATE audit_log SET who='Otro' WHERE id=?", [r.insertId]);
    expect(await a.verify()).toMatchObject({ ok: false, broken: r.insertId });
    await d.execute("UPDATE audit_log SET who='Prueba' WHERE id=?", [r.insertId]); expect((await a.verify()).ok).toBe(true);
    // Erasing the newest record is noticed too.
    await d.execute("DELETE FROM audit_log ORDER BY seal_no DESC LIMIT 1"); expect((await a.verify()).ok).toBe(false);
    await d.execute("UPDATE audit_log SET seal_no=NULL,prev=NULL,hash=NULL"); await d.execute("DELETE FROM platform_settings WHERE `key`='audit_head'"); expect((await a.verify()).ok).toBe(true);
  });
});
