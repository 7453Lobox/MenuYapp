// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NO_MODULES } from "@/lib/billing";
import type { Reverse } from "@/lib/payment-reverse";

const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
process.env["FE_SECRET_KEY"] ||= "x".repeat(40); process.env["APP_ORIGIN"] = "https://app.test";
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/"), getRequestHeader: () => undefined }));

describe.skipIf(!url)("anular pagos y devolver dinero", () => {
  const made: string[] = [], who = randomUUID();
  let t: typeof import("@/lib/tenant.server"), m: typeof import("@/lib/payment-reverse.server"), db: typeof import("@/lib/db.server"), bill: typeof import("@/lib/billing.server");
  const as = async <T,>(slug: string, fn: () => Promise<T>) => { const x = await t.findTenant(slug); return t.withRequest({ ip: "", nonce: "", tenant: x }, fn); };
  const all = <T,>(fn: () => Promise<T>) => t.withRequest({ ip: "", nonce: "", tenant: null }, fn);
  const make = async () => { const s = `v-${randomUUID().slice(0, 8)}`; made.push(s); await db.database().execute("INSERT INTO tenants(slug,name) VALUES (?,?)", [s, s]);
    await as(s, async () => { await db.database().execute("INSERT INTO subscriptions(tenant_id,plan,started_at,paid_until,cycle_end) VALUES ({T},'esencial','2026-01-01','2026-01-10','2026-01-10')"); await db.database().execute("INSERT INTO site_settings(tenant_id,`key`,value) VALUES ({T},'service',?)", [JSON.stringify({ state: "trial", since: "2026-01-01", trialEnds: "2026-01-10" })]); }); return s; };
  const pay = async (slug: string, o: { months?: number; payload?: object; amount?: number } = {}) => { const id = randomUUID(), ref = `MY-${id}`;
    await as(slug, () => db.database().execute("INSERT INTO payments(tenant_id,id,reference,concept,months,amount,method,status,notify_status,payload) VALUES ({T},?,?,'Pago de prueba',?,?,?,'pending','manual',?)", [id, ref, o.months ?? 0, o.amount ?? 300000, "breb", o.payload ? JSON.stringify(o.payload) : null]));
    expect(await as(slug, () => bill.applyPayment(ref))).toBeTruthy(); return ref; };
  const look = async (slug: string) => as(slug, async () => { const [s] = await db.rows<{ plan: string; p: string; c: string }>(db.database(), "SELECT plan,DATE_FORMAT(paid_until,'%Y-%m-%d') AS p,DATE_FORMAT(cycle_end,'%Y-%m-%d') AS c FROM subscriptions WHERE tenant_id={T}"), l = await db.rows<{ key: string; value: string }>(db.database(), "SELECT `key`,value FROM site_settings WHERE tenant_id={T} AND `key` IN ('modules','service')"); const g = (k: string) => JSON.parse(l.find((x) => x.key === k)?.value ?? "{}"); return { plan: s!.plan, paid: s!.p, cycle: s!.c, caja: !!g("modules").caja, state: g("service").state }; });
  const row = async (slug: string, ref: string) => (await as(slug, () => db.rows<{ status: string; refunded: number; reverse_note: string }>(db.database(), "SELECT status,refunded,reverse_note FROM payments WHERE tenant_id={T} AND reference=?", [ref])))[0]!;
  const undo = (reference: string, o: Partial<Reverse> & { kind: Reverse["kind"] }) => all(() => m.reverse(who, { reference, note: "Motivo de prueba", was: 0, takeBack: true, tell: false, amount: 300000, via: "breb", ref: "", ...o } as Reverse));
  beforeAll(async () => { t = await import("@/lib/tenant.server"); m = await import("@/lib/payment-reverse.server"); db = await import("@/lib/db.server"); bill = await import("@/lib/billing.server"); });
  afterAll(async () => { for (const s of made) await db.database().execute("DELETE FROM tenants WHERE slug=?", [s]); await db.database().end(); });

  it("anular el pago de un plan deja todo como estaba, prueba incluida", async () => {
    const s = await make(), was = await look(s), ref = await pay(s, { payload: { plan: { plan: "pro", mode: "full", extraBranches: 0 }, modules: { ...NO_MODULES, caja: true } } }), now = await look(s);
    expect(now).toMatchObject({ plan: "pro", caja: true, state: "active" });
    const p = await all(() => m.preview(ref)); expect(p.changes.map((c) => c.field)).toEqual(expect.arrayContaining(["Plan", "Pagado hasta", "Módulos"])); expect(await look(s)).toEqual(now);
    await undo(ref, { kind: "void" }); expect(await look(s)).toEqual(was); expect(await row(s, ref)).toMatchObject({ status: "voided", reverse_note: "Motivo de prueba" });
    await expect(undo(ref, { kind: "void" })).rejects.toThrow("cambió");
  });
  it("devolver una parte conserva el servicio y no deja pasarse del valor", async () => {
    const s = await make(), ref = await pay(s, { months: 1, amount: 100000 }), now = await look(s);
    await undo(ref, { kind: "refund", amount: 30000, takeBack: false }); expect(await look(s)).toEqual(now); expect(await row(s, ref)).toMatchObject({ status: "paid", refunded: 30000 });
    await expect(undo(ref, { kind: "refund", amount: 30000, takeBack: false })).rejects.toThrow("cambió");
    await expect(undo(ref, { kind: "refund", amount: 70001, was: 30000 })).rejects.toThrow("hasta"); await expect(undo(ref, { kind: "void", was: 30000 })).rejects.toThrow("Ya devolviste");
    await undo(ref, { kind: "refund", amount: 70000, was: 30000 }); expect(await row(s, ref)).toMatchObject({ status: "refunded", refunded: 100000 });
  });
  it("con un pago posterior solo quita los meses de este", async () => {
    const s = await make(); await pay(s, { payload: { plan: { plan: "pro", mode: "full", extraBranches: 0 }, modules: NO_MODULES } });
    const base = await look(s), one = await pay(s, { months: 1 }), mid = await look(s); await pay(s, { months: 2 }); const now = await look(s); expect(base.paid < mid.paid && mid.paid < now.paid).toBe(true);
    await undo(one, { kind: "refund" }); const left = await look(s); expect(left.plan).toBe("pro"); expect(left.paid < now.paid && left.paid > base.paid).toBe(true);
  });
  it("un pago de Wompi no se anula: se devuelve; y el aviso lleva el valor", async () => {
    const s = await make(), ref = await pay(s, { months: 1 }); await as(s, () => db.database().execute("UPDATE payments SET method='wompi' WHERE tenant_id={T}")); await expect(undo(ref, { kind: "void" })).rejects.toThrow("Wompi");
    const sent = await undo(ref, { kind: "refund", via: "wompi", tell: true }); expect(sent!.text).toContain("300.000"); expect(sent!.text).toContain("Motivo de prueba");
  });
  it("dos devoluciones a la vez: solo entra una", async () => {
    const s = await make(), ref = await pay(s, { months: 1 }), r = await Promise.allSettled([undo(ref, { kind: "refund", amount: 200000, takeBack: false }), undo(ref, { kind: "refund", amount: 200000, takeBack: false })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1); expect((await row(s, ref)).refunded).toBe(200000);
  });
});
