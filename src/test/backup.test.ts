// @vitest-environment node
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPT = path.resolve(__dirname, "../../deploy/nube.mjs"), box = new Map<string, Buffer>(); let dir = "", base = "", spoil = false, server: http.Server;
const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");
const run = (args: string[], over: Record<string, string> = {}) => new Promise<{ out: string; err: string; code: number }>((ok) => execFile(process.execPath, [SCRIPT, ...args], { env: { PATH: process.env["PATH"], R2_ENDPOINT: base, R2_BUCKET: "copias", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secreto", BACKUP_KEY: "ABCDE-FGHJK-LMNPQ-RSTUV-WXYZ2-34567-89ABC-DEFGH", ...over } as unknown as NodeJS.ProcessEnv }, (e, out, err) => ok({ out, err, code: e ? 1 : 0 })));
beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "copia-"));
  server = http.createServer((q, r) => {
    const u = new URL(q.url!, "http://x"), key = decodeURIComponent(u.pathname.replace("/copias/", "")), parts: Buffer[] = []; q.on("data", (x: Buffer) => parts.push(x)); q.on("end", () => {
      if (!/^AWS4-HMAC-SHA256 Credential=id\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=.*host.*, Signature=[a-f0-9]{64}$/.test(q.headers.authorization ?? "")) { r.statusCode = 403; r.end("<Error><Code>AccessDenied</Code></Error>"); return; }
      if (q.method === "PUT") { const b = Buffer.concat(parts); box.set(key, spoil ? b.subarray(1) : b); r.setHeader("etag", `"${createHash("md5").update(box.get(key)!).digest("hex")}"`); r.end(); }
      else if (q.method === "DELETE") { box.delete(key); r.statusCode = 204; r.end(); }
      else if (u.searchParams.get("list-type")) r.end(`<R><IsTruncated>false</IsTruncated>${[...box].map(([k, v]) => `<Contents><Key>${k}</Key><Size>${v.length}</Size></Contents>`).join("")}</R>`);
      else if (box.has(key)) r.end(box.get(key)); else { r.statusCode = 404; r.end("<Error><Code>NoSuchKey</Code></Error>"); }
    });
  }); await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

describe("copias fuera del servidor", () => {
  it("sube cifrado y se recupera idéntico", async () => {
    expect(await run(["probar"])).toMatchObject({ code: 0 }); expect(box.size).toBe(0);
    const name = `${day(0)}-041500`, file = path.join(dir, `${name}.tar`), data = Buffer.concat([Buffer.from("CLAVE-VISIBLE"), randomBytes(300_000)]); writeFileSync(file, data);
    expect(await run(["subir", file])).toMatchObject({ code: 0 }); const saved = box.get(`menuyapp/${name}.copia`)!; expect(saved.includes("CLAVE-VISIBLE")).toBe(false);
    expect(await run(["bajar", name, `${file}.b`])).toMatchObject({ code: 0 }); expect(readFileSync(`${file}.b`).equals(data)).toBe(true); expect((await run(["lista"])).out).toContain(name);
  });
  it("no abre con otra clave ni si está dañada, y avisa si llega incompleta", async () => {
    const name = `${day(0)}-041500`; expect((await run(["bajar", name, path.join(dir, "x")], { BACKUP_KEY: "Z".repeat(40) })).err).toMatch(/clave de recuperación/);
    const v = Buffer.from(box.get(`menuyapp/${name}.copia`)!); v[5000]! ^= 1; box.set(`menuyapp/${day(1)}-041500.copia`, v); expect((await run(["bajar", `${day(1)}-041500`, path.join(dir, "y")])).code).toBe(1);
    spoil = true; const f = path.join(dir, `${day(0)}-050000.tar`); writeFileSync(f, "hola"); expect((await run(["subir", f])).err).toMatch(/incompleta/); spoil = false;
    expect((await run(["lista"], { R2_ACCESS_KEY_ID: "otra" })).err).toMatch(/no tiene permiso/); expect((await run(["lista"], { R2_ENDPOINT: "http://ejemplo.com" })).err).toMatch(/https/);
  });
  it("deja 30 días y la primera de cada mes, y no borra nada ajeno", async () => {
    box.clear(); for (let n = 1; n < 100; n++) box.set(`menuyapp/${day(n)}-041500.copia`, Buffer.from("x")); box.set("menuyapp/foto.jpg", Buffer.from("x")); box.set("otra/20200101-000000.copia", Buffer.from("x")); box.set("menuyapp/20200101-041500.copia", Buffer.from("x"));
    const f = path.join(dir, `${day(0)}-060000.tar`); writeFileSync(f, "hola"); expect(await run(["subir", f])).toMatchObject({ code: 0 });
    const left = [...box.keys()]; expect(left).toContain("menuyapp/foto.jpg"); expect(left).toContain("otra/20200101-000000.copia"); expect(left).not.toContain("menuyapp/20200101-041500.copia");
    for (let n = 0; n <= 30; n++) expect(left.some((k) => k.includes(day(n)))).toBe(true);
    const old = left.filter((k) => /^menuyapp\/\d{8}-/.test(k) && k.slice(9, 17) < day(30)); expect(old.length).toBeGreaterThan(0); expect(old.length).toBeLessThanOrEqual(4); expect(new Set(old.map((k) => k.slice(9, 15))).size).toBe(old.length);
  });
});
