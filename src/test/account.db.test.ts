// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { canEditMenu, canEditSite, type TeamRole } from "@/lib/team-rules";
import { newDesign } from "@/templates/design";
import type { Actor } from "@/lib/session.server";

const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
process.env["APP_ORIGIN"] ??= "http://localhost:3008";
process.env["FE_SECRET_KEY"] ??= Buffer.alloc(32, 7).toString("base64");
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/") }));

it("marca, contenido, legal y facturación son solo del Súper Admin", () => {
  for (const r of ["owner", "admin", "caja", "mesero", "cocina", "domiciliario"] as TeamRole[]) expect(canEditSite(r)).toBe(false);
  expect(canEditSite("superadmin")).toBe(true); expect(canEditMenu("owner")).toBe(true);
});
it("un diseño programado empieza y termina a su hora", async () => {
  const { normalizeBox, pickDesign } = await import("@/lib/design.server"), live = newDesign("brasa"), night = newDesign("brasa-carbon");
  const box = normalizeBox({ saved: [{ id: "n", name: "Noche", d: night }], plans: [{ id: "p", saved: "n", on: true, days: [0, 1, 2, 3, 4, 5, 6], from: "18:00", to: "23:00", start: "", end: "" }] });
  const at = (h: string) => pickDesign(live, box, new Date(`2026-06-10T${h}:00-05:00`), "America/Bogota");
  expect(at("12:00").plan).toBeNull(); expect(at("12:00").design?.v).toBe("brasa"); expect(at("19:00").design?.v).toBe("brasa-carbon"); expect(at("23:30").plan).toBeNull();
});
describe.skipIf(!url)("mi cuenta", () => {
  const stamp = Date.now(), pass = "Clave#Segura2026", mail = `cuenta${stamp}@prueba.test`; let me: Actor, slug = "";
  beforeAll(async () => {
    const { createTenant, inTransaction, newId } = await import("@/lib/create.server"), id = newId(), hash = await (await import("bcryptjs")).hash(pass, 4);
    await inTransaction(async (c) => {
      await c.execute("INSERT INTO accounts(id,email,display_name,password_hash,lang) VALUES (?,?,?,?,'es')", [id, mail, "Ana Prueba", hash]);
      slug = (await createTenant(c, { name: `Cierre ${stamp}`, country: "CO", lang: "es", template: "cafe", style: "cafe-vapor", whatsapp: "3001234567", sample: false, ownerId: id })).slug;
    });
    me = { id, email: mail, name: "Ana Prueba", role: "owner", is_superadmin: 0, password_hash: hash, session_version: 0 } as unknown as Actor;
  });
  it("el estilo elegido al crear queda puesto", async () => {
    const { database, rows } = await import("@/lib/db.server");
    const [r] = await rows<{ value: string }>(database(), "/*all-tenants*/ SELECT s.value FROM site_settings s JOIN tenants t ON t.id=s.tenant_id WHERE t.slug=? AND s.`key`='design'", [slug]);
    expect(JSON.stringify(r)).toContain("cafe-vapor");
  });
  it("guarda el perfil y pide la contraseña para cambiar el correo", async () => {
    const a = await import("@/lib/account.server"); await a.saveProfile(me, { name: "Ana María", phone: "300 111 2233", photo: "" });
    expect(await a.readAccount(me.id)).toMatchObject({ name: "Ana María", phone: "300 111 2233" });
    await expect(a.changeEmail(me, `otro${stamp}@prueba.test`, "mala")).rejects.toThrow(/contraseña/);
    expect((await a.readAccount(me.id)).places.map((p) => p.slug)).toEqual([slug]);
  });
  it("cerrar la cuenta exige la contraseña, borra los datos y cierra el menú sin otro dueño", async () => {
    const a = await import("@/lib/account.server"), { database, rows } = await import("@/lib/db.server");
    await expect(a.closeAccount(me, "mala")).rejects.toThrow(/contraseña/); await a.closeAccount(me, pass);
    const [x] = await rows<Record<string, unknown>>(database(), "SELECT * FROM accounts WHERE id=?", [me.id]);
    expect(JSON.stringify(x ?? {})).not.toMatch(new RegExp(`${mail}|Ana|300 111`));
    const [s] = await rows<{ value: unknown }>(database(), "/*all-tenants*/ SELECT s.value FROM site_settings s JOIN tenants t ON t.id=s.tenant_id WHERE t.slug=? AND s.`key`='service'", [slug]);
    expect(JSON.stringify(s)).toContain("closed");
  });
});
