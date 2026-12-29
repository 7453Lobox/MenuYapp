// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { beforePlan } from "@/lib/service";
import type { Actor } from "@/lib/session.server";

const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
process.env["FE_SECRET_KEY"] ||= Buffer.alloc(32, 7).toString("base64"); process.env["APP_ORIGIN"] ??= "http://localhost:3008";
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/"), getRequestHeader: () => undefined }));

it("la mensualidad solo se paga con un plan ya comprado", () => {
  expect(beforePlan({ state: "trial", trialEnds: "2026-12-30" })).toBe(true);
  expect(beforePlan({ state: "suspended", trialEnds: "2026-12-30" })).toBe(true);
  expect(beforePlan({ state: "suspended", trialEnds: "" })).toBe(false); expect(beforePlan({ state: "active", trialEnds: "" })).toBe(false);
});

describe.skipIf(!url)("cuentas ajenas y pedidos cobrados", () => {
  const n = randomUUID().slice(0, 8), A = `sa-${n}`, B = `sb-${n}`, C = `sc-${n}`, mail = `ajeno-${n}@prueba.test`, key = "Llave#Nueva2026";
  let db: typeof import("@/lib/db.server"), t: typeof import("@/lib/tenant.server"), inv: typeof import("@/lib/invites.server"), pos: typeof import("@/lib/pos.server"), cr: typeof import("@/lib/create.server");
  const as = async <T,>(slug: string, fn: () => Promise<T>) => { const x = await t.findTenant(slug); return t.withRequest({ ip: "", nonce: "", tenant: x }, fn); };
  const add = (slug: string, email = mail) => as(slug, async () => cr.inTransaction((c) => inv.addToTeam(c, { email, name: "Persona", password: key, role: "mesero", createdIn: t.tenantId() })));
  const role = (slug: string, id: string) => as(slug, async () => (await db.rows<{ role: string }>(db.database(), "SELECT role FROM user_roles WHERE tenant_id={T} AND user_id=?", [id]))[0]?.role);
  const pend = (slug: string, id: string) => as(slug, () => inv.pendingInvite(db.database(), id));
  const identity = (id: string) => db.database().execute("INSERT INTO identities(provider,subject,user_id) VALUES ('google',?,?)", [randomUUID(), id]);
  const identities = async (id: string) => (await db.rows(db.database(), "SELECT subject FROM identities WHERE user_id=?", [id])).length;
  beforeAll(async () => {
    db = await import("@/lib/db.server"); t = await import("@/lib/tenant.server"); inv = await import("@/lib/invites.server"); pos = await import("@/lib/pos.server"); cr = await import("@/lib/create.server");
    for (const s of [A, B, C]) await db.database().execute("INSERT INTO tenants(slug,name) VALUES (?,?)", [s, s]);
  });
  afterAll(async () => { for (const s of [A, B, C]) await db.database().execute("DELETE FROM tenants WHERE slug=?", [s]); await db.database().execute("DELETE FROM accounts WHERE email LIKE ?", [`%${n}@prueba.test`]); await db.database().end(); });

  it("quien abrió la cuenta de otro no gana acceso cuando un segundo restaurante lo agrega", async () => {
    const first = await add(A); expect(first.waiting).toBe(false); expect(await role(A, first.id)).toBe("mesero");
    const second = await add(B); expect(second).toEqual({ id: first.id, waiting: true }); expect(await role(B, first.id)).toBeUndefined();
    const p = (await pend(B, first.id))!; expect(p).toMatchObject({ role: "mesero", expired: false, renew: true });
    expect(await (await import("bcryptjs")).compare(key, p.hash)).toBe(true);
    expect(await as(B, () => cr.inTransaction((c) => inv.join(c, first.id, "otra")))).toBe(false); expect(await role(B, first.id)).toBeUndefined();
    expect(await as(B, () => cr.inTransaction((c) => inv.join(c, first.id, p.hash)))).toBe(true); expect(await role(B, first.id)).toBe("mesero"); expect(await pend(B, first.id)).toBeNull();
  });
  it("una invitación vencida no abre y agregar otra vez cambia la clave", async () => {
    const { id } = await add(C); const old = (await pend(C, id))!.hash;
    await as(C, () => db.database().execute("UPDATE team_invites SET expires_at='2020-01-01' WHERE tenant_id={T} AND user_id=?", [id]));
    expect((await pend(C, id))!.expired).toBe(true); expect(await as(C, () => cr.inTransaction((c) => inv.join(c, id, old)))).toBe(false);
    await add(C); expect(await pend(C, id)).toMatchObject({ expired: false }); expect((await pend(C, id))!.hash).not.toBe(old);
  });
  it("comprobar el correo abre lo pendiente y quita los ingresos de quien lo abrió", async () => {
    const { id } = await add(C); await identity(id);
    await cr.inTransaction((c) => inv.proven(c, id)); expect(await role(C, id)).toBe("mesero"); expect(await identities(id)).toBe(0);
    await identity(id); await cr.inTransaction((c) => inv.proven(c, id)); expect(await identities(id)).toBe(1);
    await as(C, () => db.database().execute("DELETE FROM user_roles WHERE tenant_id={T} AND user_id=?", [id])); expect((await add(C)).waiting).toBe(false);
  });
  it("cambiar el correo quita Google y Facebook y deja el correo sin comprobar", async () => {
    const bcrypt = await import("bcryptjs"), [x] = await db.rows<{ id: string }>(db.database(), "SELECT id FROM accounts WHERE email=?", [mail]), id = x!.id, hash = await bcrypt.hash(key, 4);
    await db.database().execute("UPDATE accounts SET password_hash=? WHERE id=?", [hash, id]);
    await t.withRequest({ ip: "", nonce: "", tenant: null }, async () => (await import("@/lib/account.server")).changeEmail({ id, email: mail, password_hash: hash } as unknown as Actor, `nuevo-${n}@prueba.test`, key));
    expect(await identities(id)).toBe(0); const [r] = await db.rows<{ v: unknown }>(db.database(), "SELECT email_verified_at AS v FROM accounts WHERE id=?", [id]); expect(r!.v).toBeNull();
  });
  it("un pedido cobrado no se cancela ni vuelve a pendiente hasta anular su comprobante", async () => {
    const order = async (o: { paid?: boolean; tab?: string; demo?: boolean }) => { const id = randomUUID(), rec = randomUUID(); await as(A, async () => {
      if (o.tab) await db.database().execute("INSERT INTO receipts(tenant_id,id,number,tab_id,subtotal,total,cashier_id,created_at) VALUES ({T},?,?,?,20000,20000,UUID(),UTC_TIMESTAMP(3))", [rec, Math.floor(Math.random() * 1e6), o.tab]);
      if (o.paid) await db.database().execute("INSERT INTO receipts(tenant_id,id,number,order_id,subtotal,total,cashier_id,created_at) VALUES ({T},?,?,?,20000,20000,UUID(),UTC_TIMESTAMP(3))", [rec, Math.floor(Math.random() * 1e6), id]);
      await db.database().execute("INSERT INTO orders(tenant_id,id,client_token,code,customer_name,customer_phone,delivery,payment,status,total,created_at,receipt_id,tab_id,is_demo) VALUES ({T},?,?,?,'Ana','3001234567','recoger','Efectivo','confirmed',20000,UTC_TIMESTAMP(3),?,?,?)", [id, randomUUID(), id.slice(0, 8), o.paid ? rec : null, o.tab ?? null, !!o.demo]); }); return { id, rec }; };
    const status = (id: string) => as(A, async () => (await db.rows<{ status: string }>(db.database(), "SELECT status FROM orders WHERE tenant_id={T} AND id=?", [id]))[0]!.status);
    const set = (id: string, s: "pending" | "cancelled" | "confirmed", slug = A) => as(slug, () => pos.setStatus(id, s));
    const tab = randomUUID(); await as(A, () => db.database().execute("INSERT INTO table_tabs(tenant_id,id,table_number,status,opened_at) VALUES ({T},?,'5','open',UTC_TIMESTAMP(3))", [tab]));
    for (const x of [await order({ paid: true }), await order({ tab })]) {
      await expect(set(x.id, "cancelled")).rejects.toThrow(/anula/); await expect(set(x.id, "pending")).rejects.toThrow(/anula/); expect(await status(x.id)).toBe("confirmed");
      await as(A, () => db.database().execute("UPDATE receipts SET voided_at=UTC_TIMESTAMP() WHERE tenant_id={T} AND id=?", [x.rec])); await set(x.id, "cancelled"); expect(await status(x.id)).toBe("cancelled");
    }
    const free = await order({}), demo = await order({ demo: true });
    await expect(set(free.id, "cancelled", B)).rejects.toThrow(); expect(await status(free.id)).toBe("confirmed");
    await set(free.id, "pending"); expect(await status(free.id)).toBe("pending"); await set(demo.id, "cancelled"); expect(await status(demo.id)).toBe("cancelled");
  });
});
