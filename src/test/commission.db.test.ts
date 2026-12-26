// @vitest-environment node
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { commissionOf, DEFAULT_RULE, normalizeRule, normalizeTenantRule } from "@/lib/commission";
import { csv } from "@/lib/csv";

const url = process.env["TEST_MYSQL_URL"]; if (url) process.env["MYSQL_URL"] = url;
process.env["FE_SECRET_KEY"] ??= Buffer.alloc(32, 7).toString("base64");
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/") }));

// The log has its own test, which seals the whole table: writing in it from here at the same time would break that check.
const audit = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/session.server", async (real) => ({ ...(await real<object>()), audit }));

describe("cuentas de la comisión", () => {
  it("calcula por porcentaje y por plato, y redondea", () => {
    expect(commissionOf({ kind: "percent", rate: 250 }, 3, 45_000)).toBe(1125); expect(commissionOf({ kind: "percent", rate: 333 }, 1, 100)).toBe(3); expect(commissionOf({ kind: "dish", rate: 300 }, 4, 99)).toBe(1200);
  });
  it("viene apagada y no acepta valores raros", () => {
    expect(normalizeTenantRule(null)).toMatchObject({ on: false, since: "" }); expect(normalizeRule({ kind: "percent", rate: 9000 })).toEqual(DEFAULT_RULE); expect(normalizeRule({ kind: "dish", rate: -5 }).rate).toBeGreaterThan(0);
  });
  it("el archivo de Excel no ejecuta fórmulas", () => { expect(csv([["=1+1", -2.5]])).toBe("\uFEFF\"'=1+1\";\"-2,5\""); });
});
describe.skipIf(!url)("registro de comisiones", () => {
  let id = 0, slug = "", db: typeof import("@/lib/db.server"), T: typeof import("@/lib/tenant.server"), C: typeof import("@/lib/commission.server");
  const t = async () => (await T.findTenant(slug))!, as = async <R,>(fn: () => Promise<R>) => T.withRequest({ ip: "", nonce: "", tenant: await t() }, fn);
  const order = (at: string, over: { status?: string; source?: string; demo?: number } = {}) => as(async () => {
    const o = randomUUID();
    await db.database().execute("INSERT INTO orders(tenant_id,id,client_token,customer_name,customer_phone,delivery,payment,status,total,created_at,is_demo,source) VALUES ({T},?,?,'Ana','3001234567','recoger','Efectivo',?,30000,?,?,?)", [o, randomUUID(), over.status ?? "confirmed", at, over.demo ?? 0, over.source ?? "web"]);
    await db.database().execute("INSERT INTO order_items(id,order_id,item_id,category_id,name,unit_base_price,quantity,line_total,addons) VALUES (?,?,'d','c','Plato',10000,3,30000,'[]')", [randomUUID(), o]); return o;
  });
  const status = (o: string, s: string) => as(() => db.database().execute("UPDATE orders SET status=? WHERE tenant_id={T} AND id=?", [s, o]));
  const now = () => new Date().toISOString().slice(0, 19).replace("T", " "), sync = async () => { await C.syncOne(await t()); return (await as(() => C.mine()))!; };
  const since = (iso: string) => as(() => db.database().execute("UPDATE site_settings SET value=JSON_SET(value,'$.since',?) WHERE tenant_id={T} AND `key`='commission'", [iso]));
  beforeAll(async () => {
    db = await import("@/lib/db.server"); T = await import("@/lib/tenant.server"); C = await import("@/lib/commission.server"); slug = `pcom-${Date.now().toString(36)}`;
    const [r] = await db.database().execute("INSERT INTO tenants(slug,name,country,currency,lang,template) VALUES (?,'Prueba comisión','CO','COP','es','brasa')", [slug]) as unknown as [{ insertId: number }]; id = r.insertId;
    return async () => { await as(async () => { await db.database().execute("DELETE FROM orders WHERE tenant_id={T}"); }); await db.database().execute("DELETE FROM tenants WHERE id=?", [id]); };
  });
  it("apagada cuenta los platos pero no cobra", async () => {
    await order(now()); await C.syncOne(await t()); expect(await as(() => C.mine())).toBeNull();
    const row = (await C.overview()).list.find((x) => x.slug === slug)!; expect(row.last30).toMatchObject({ orders: 1, dishes: 3, base: 30_000 }); expect(row.last30.would).toBeGreaterThan(0); expect(row.open.amount).toBe(0);
  });
  it("encendida cobra solo lo nuevo, una vez, y devuelve lo cancelado", async () => {
    await C.setTenant(slug, true, { kind: "percent", rate: 500, waiter: false, late: false }); expect(audit).toHaveBeenLastCalledWith("commission.on", "5 % del valor de los platos", null, undefined, expect.objectContaining({ ref: "Prueba comisión" })); await since(new Date(Date.now() - 60_000).toISOString());
    await as(() => db.database().execute("UPDATE orders SET created_at=DATE_SUB(created_at, INTERVAL 1 HOUR) WHERE tenant_id={T}"));
    const o = await order(now()); await order(now(), { status: "pending" }); await order(now(), { source: "mesero" }); await order(now(), { demo: 1 });
    expect((await sync()).month).toEqual({ orders: 1, dishes: 3, base: 30_000, amount: 1500 }); expect((await sync()).month.amount).toBe(1500);
    await status(o, "cancelled"); expect((await sync()).month).toMatchObject({ orders: 0, amount: 0 });
    await status(o, "confirmed"); expect((await sync()).month.amount).toBe(1500);
  });
  it("cambiar la regla no toca lo ya anotado", async () => {
    await C.setTenant(slug, true, { kind: "dish", rate: 200, waiter: false, late: false }); expect((await sync()).month.amount).toBe(1500);
    await order(now()); expect((await sync()).month.amount).toBe(2100);
  });
  it("cierra el mes una sola vez y descuenta después lo cancelado", async () => {
    const past = new Date(); past.setUTCDate(1); past.setUTCDate(-9); const at = past.toISOString().slice(0, 19).replace("T", " "); await since(new Date(past.getTime() - 1000).toISOString());
    // The older order of the first test is now inside the dates too: it counts in this month, not in the cut.
    const o = await order(at); const a = await Promise.all([sync(), sync()]); expect(a[1].cuts).toHaveLength(1); expect(a[1].cuts[0]).toMatchObject({ period: at.slice(0, 7), orders: 1, dishes: 3, amount: 600, status: "pending" });
    const open = a[1].month.amount; await status(o, "cancelled"); const b = await sync(); expect(b.cuts[0]!.amount).toBe(600); expect(b.month.amount).toBe(open - 600);
    await C.setCut(b.cuts[0]!.id, "paid"); expect((await sync()).cuts[0]).toMatchObject({ status: "paid" });
    expect((await C.detail(slug, b.cuts[0]!.id)).rows).toHaveLength(1);
  });
  it("apagarla deja de anotar y conserva lo anterior", async () => {
    const was = (await sync()).month.amount; await C.setTenant(slug, false, DEFAULT_RULE); await order(now()); const m = await sync(); expect(m.on).toBe(false); expect(m.month.amount).toBe(was);
  });
  it("todos los reportes contestan", async () => {
    const { REPORTS } = await import("@/lib/reports"), { report } = await import("@/lib/reports.server"), f = { days: 30, tz: "America/Bogota" } as Parameters<typeof report>[1];
    for (const id of Object.keys(REPORTS) as (keyof typeof REPORTS)[]) { const r = await report(id, f); expect(r.cards.length).toBeGreaterThan(2); for (const x of r.rows) expect(x).toHaveLength(r.cols.length); }
    const r = await report("restaurantes", f), row = r.rows.find((x) => x[0] === "Prueba comisión")!; expect(row[1]).toBeGreaterThanOrEqual(3);
  });
});
