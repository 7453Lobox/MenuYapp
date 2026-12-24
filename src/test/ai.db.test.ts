// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env["TEST_MYSQL_URL"];
if (url) process.env["MYSQL_URL"] = url;
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => undefined, setCookie: () => undefined, setResponseHeader: () => undefined, getRequest: () => new Request("http://localhost/") }));

/** A stand-in for the Claude API: nothing leaves this computer and nothing is charged. */
let answer: unknown = {}, status = 200, stop = "end_turn", calls = 0;
const fake = createServer((q, r) => {
  q.resume().on("end", () => {
    calls++;
    if (status !== 200) { r.writeHead(status, { "content-type": "application/json" }); r.end(JSON.stringify({ type: "error", error: { type: "x", message: "x" } })); return; }
    const ev = (type: string, o: object) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`);
    r.writeHead(200, { "content-type": "text/event-stream" });
    ev("message_start", { message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1 } } });
    ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
    ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: JSON.stringify(answer) } });
    ev("content_block_stop", { index: 0 }); ev("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 100 } }); ev("message_stop", {}); r.end();
  });
}) as Server;

describe.skipIf(!url)("asistente con inteligencia artificial", () => {
  type M = { t: typeof import("@/lib/tenant.server"); ai: typeof import("@/lib/ai.server"); menu: typeof import("@/lib/menu.server"); imp: typeof import("@/lib/menu-import.server"); pos: typeof import("@/lib/pos.server"); db: typeof import("@/lib/db.server") };
  let m: M, one = 0, two = 0;
  const as = <T,>(id: number, fn: () => Promise<T>) => m.t.withRequest({ ip: "", nonce: "", tenant: { id, slug: `x${id}`, name: "x", country: "CO", currency: "COP", lang: "es", template: "brasa", status: "active", demo: false } }, fn);
  const finish = (tenant: number, id: string) => vi.waitFor(async () => { const j = await as(tenant, async () => m.ai.jobState(id)); if (j.state === "working") throw new Error("todavía"); return j; }, { timeout: 5000 });
  beforeAll(async () => {
    await new Promise<void>((ok) => fake.listen(0, "127.0.0.1", ok));
    process.env["ANTHROPIC_API_KEY"] = "prueba"; process.env["ANTHROPIC_BASE_URL"] = `http://127.0.0.1:${(fake.address() as { port: number }).port}`; process.env["AI_MONTHLY_LIMIT"] = "1000000";
    m = { t: await import("@/lib/tenant.server"), ai: await import("@/lib/ai.server"), menu: await import("@/lib/menu.server"), imp: await import("@/lib/menu-import.server"), pos: await import("@/lib/pos.server"), db: await import("@/lib/db.server") };
    const mk = async () => { const s = `ai-${randomUUID().slice(0, 8)}`; return (await m.pos.run(m.db.database(), "INSERT INTO tenants(slug,name) VALUES (?,?)", [s, s])).insertId; };
    one = await mk(); two = await mk();
  });
  afterAll(async () => { const db = m.db.database(); await db.execute("DELETE FROM tenants WHERE id IN (?,?)", [one, two]); await db.end(); fake.close(); });

  it("lee la carta, no guarda nada solo y solo la ve su restaurante", async () => {
    answer = { dishes: [{ category: "Sopas", name: "Ajiaco", desc: "Con guascas", price: "$32.000", sizes: [] }, { category: "sopas", name: "Crema", desc: "", price: "", sizes: [] }, { category: "Pizzas", name: "Margarita", desc: "", price: "", sizes: [{ name: "Personal", price: "24.000" }, { name: "Familiar", price: "52.000" }] }] };
    const id = await as(one, () => m.ai.scanMenu([{ type: "image/png", data: "aGk=" }])), job = await finish(one, id);
    expect(job.dishes?.map((d) => d.price)).toEqual([32000, 0, 0]);
    expect((await as(one, m.menu.readMenu)).items).toHaveLength(0);
    await expect(as(two, async () => m.ai.jobState(id))).rejects.toThrow("ya no está");
    await as(one, () => m.pos.tx((c) => m.imp.addDishes(c, job.dishes!)));
    const menu = await as(one, m.menu.readMenu);
    expect(menu.categories.map((c) => c.name)).toEqual(["Sopas", "Pizzas"]);
    expect(menu.items.map((i) => [i.name, i.price, i.visible])).toEqual([["Ajiaco", 32000, true], ["Crema", 0, false], ["Margarita", 24000, true]]);
    expect((await as(two, m.menu.readMenu)).items).toHaveLength(0);
  });
  it("al traducir respeta lo que escribió el dueño e ignora platos ajenos", async () => {
    const menu = await as(one, m.menu.readMenu), dish = menu.items[0]!;
    await as(one, () => m.pos.tx((c) => m.menu.saveItem(c, { ...dish, i18n: { en: { name: "My soup" } } } as Parameters<typeof m.menu.saveItem>[1])));
    answer = { items: [{ id: `i:${dish.id}`, name: "Other name", desc: "With guascas" }, { id: "i:ajeno", name: "x", desc: "" }] };
    const id = await as(one, () => m.ai.translateMenu(["en"]));
    expect((await finish(one, id!)).state).toBe("done");
    expect((await as(one, m.menu.readMenu)).items[0]?.i18n).toEqual({ en: { name: "My soup", desc: "With guascas" } });
  });
  it("solo recomienda platos que existen y están a la venta", async () => {
    const menu = await as(one, m.menu.readMenu), id = (n: string) => menu.items.find((i) => i.name === n)!.id;
    answer = { picks: [{ id: "inventado", why: "x" }, { id: id("Crema"), why: "oculto" }, { id: id("Ajiaco"), why: "Reconfortante" }] };
    expect(await as(one, () => m.ai.recommend("algo caliente", "es"))).toEqual([{ id: id("Ajiaco"), why: "Reconfortante" }]);
  });
  it("sin clave válida, respuesta cortada o tope superado: mensaje claro y nada más", async () => {
    stop = "refusal"; await expect(as(one, () => m.ai.describeDish("Ajiaco", ""))).rejects.toThrow("Intenta de nuevo"); stop = "end_turn";
    status = 401; await expect(as(one, () => m.ai.describeDish("Ajiaco", ""))).rejects.toThrow("no está activada"); status = 200;
    process.env["AI_MONTHLY_LIMIT"] = "1"; const before = calls;
    await expect(as(one, () => m.ai.describeDish("Ajiaco", ""))).rejects.toThrow("límite de este mes");
    delete process.env["ANTHROPIC_API_KEY"];
    await expect(as(one, () => m.ai.describeDish("Ajiaco", ""))).rejects.toThrow("no está activada");
    expect(calls).toBe(before);
  });
});
