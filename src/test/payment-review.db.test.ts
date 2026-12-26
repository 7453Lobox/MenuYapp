// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NO_MODULES } from "@/lib/billing";

const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
process.env["FE_SECRET_KEY"] ||= "x".repeat(40); process.env["APP_ORIGIN"] = "https://app.test";
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/"), getRequestHeader: () => undefined }));
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe.skipIf(!url)("pagos por transferencia con captura", () => {
  const a = `r-${randomUUID().slice(0, 8)}`, b = `s-${randomUUID().slice(0, 8)}`;
  let t: typeof import("@/lib/tenant.server"), m: typeof import("@/lib/payment-review.server"), db: typeof import("@/lib/db.server");
  const as = async <T,>(slug: string, fn: () => Promise<T>) => { const x = await t.findTenant(slug); return t.withRequest({ ip: "", nonce: "", tenant: x }, fn); };
  const all = <T,>(fn: () => Promise<T>) => t.withRequest({ ip: "", nonce: "", tenant: null }, fn);
  const pay = async (slug: string) => { const id = randomUUID(), ref = `MY-${id}`;
    await as(slug, () => db.database().execute("INSERT INTO payments(tenant_id,id,reference,concept,months,amount,method,status,notify_status,payload,proof_via) VALUES ({T},?,?,'Plan de prueba',0,2220000,'breb','pending','manual',?,'whatsapp')", [id, ref, JSON.stringify({ plan: { plan: "pro", mode: "full", extraBranches: 0 }, modules: { ...NO_MODULES, caja: true } })]));
    return ref; };
  const row = async (slug: string, ref: string) => (await as(slug, () => db.rows<{ status: string; review: string; review_note: string; proof_via: string }>(db.database(), "SELECT status,review,review_note,proof_via FROM payments WHERE tenant_id={T} AND reference=?", [ref])))[0]!;
  beforeAll(async () => {
    t = await import("@/lib/tenant.server"); m = await import("@/lib/payment-review.server"); db = await import("@/lib/db.server");
    for (const s of [a, b]) { await db.database().execute("INSERT INTO tenants(slug,name) VALUES (?,?)", [s, s]); await as(s, () => db.database().execute("INSERT INTO subscriptions(tenant_id,plan,started_at,paid_until,cycle_end) VALUES ({T},'pro','2026-01-01','2026-01-01','2027-01-01')")); }
  });
  afterAll(async () => { await db.database().execute("DELETE FROM tenants WHERE slug IN (?,?)", [a, b]); await db.database().end(); });

  it("la captura solo la ve su restaurante, y solo él la cambia", async () => {
    const ref = await pay(a);
    await as(a, () => m.changeMine(ref, PNG));
    expect(await as(a, () => m.myProof(ref))).toBe(PNG); expect(await as(b, () => m.myProof(ref))).toBeNull();
    await expect(as(b, () => m.changeMine(ref, null))).rejects.toThrow("ya no está en revisión");
    await expect(as(a, () => m.changeMine(ref, "data:image/png;base64,PHNjcmlwdD4="))).rejects.toThrow("no es válida");
    expect((await row(a, ref)).proof_via).toBe("file");
    expect(await as(a, () => m.waitingPayment(db.database()))).toMatchObject({ reference: ref }); expect(await as(b, () => m.waitingPayment(db.database()))).toBeNull();
    await as(a, () => m.changeMine(ref, null));
    expect(await row(a, ref)).toMatchObject({ status: "failed", review: "cancelled" }); expect(await as(a, () => m.waitingPayment(db.database()))).toBeNull();
    await expect(all(() => m.confirmHere(ref))).rejects.toThrow("ya no está pendiente");
  });
  it("pedir otra captura no cierra el pago, y rechazarlo sí", async () => {
    const ref = await pay(a);
    await all(() => m.answer(ref, false, "No se lee el valor")); expect(await row(a, ref)).toMatchObject({ status: "pending", review: "resend", review_note: "No se lee el valor" });
    await as(a, () => m.changeMine(ref, PNG)); expect(await row(a, ref)).toMatchObject({ status: "pending", review: "", review_note: "" });
    const s = await all(() => m.answer(ref, true, "No llegó el dinero")); expect(await row(a, ref)).toMatchObject({ status: "failed", review: "rejected" }); expect(s!.text).toContain("No llegó el dinero");
    await expect(all(() => m.answer(ref, true, "Otra vez"))).rejects.toThrow();
  });
  it("al confirmar activa el plan una sola vez y prepara el agradecimiento", async () => {
    const ref = await pay(b), s = await all(() => m.confirmHere(ref));
    expect((await row(b, ref)).status).toBe("paid"); expect(s!.text).toContain(b); expect(s!.text).toContain("También te puede servir"); expect(s!.text).not.toContain("puede servir Caja"); expect(s!.text).not.toContain("{");
    const on = await as(b, async () => (await import("@/lib/pos.server")).getModules()); expect(on.caja).toBe(true);
    await expect(all(() => m.confirmHere(ref))).rejects.toThrow("ya no está pendiente");
  });
  it("borra las capturas de más de 12 meses y conserva las recientes", async () => {
    const old = await pay(a), now = await pay(b);
    await as(a, () => m.changeMine(old, PNG)); await as(b, () => m.changeMine(now, PNG));
    await as(a, () => db.database().execute("UPDATE payment_proofs SET created_at=UTC_TIMESTAMP()-INTERVAL 13 MONTH WHERE tenant_id={T}"));
    await m.purgeProofs(); expect(await as(a, () => m.myProof(old))).toBeNull(); expect(await as(b, () => m.myProof(now))).toBe(PNG);
  });
});
