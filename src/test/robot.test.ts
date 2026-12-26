// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { person, ROBOT_MSG, robotKey } from "@/lib/robot.server";

const answer = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
beforeEach(() => { vi.stubEnv("TURNSTILE_SITE_KEY", "sitio"); vi.stubEnv("TURNSTILE_SECRET_KEY", "secreta"); vi.spyOn(console, "error").mockImplementation(() => undefined); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it("sin las dos claves no estorba", async () => { vi.stubEnv("TURNSTILE_SECRET_KEY", ""); expect(robotKey()).toBe(""); await expect(person(undefined)).resolves.toBeUndefined(); });
it("frena a quien no trae prueba o la trae falsa", async () => { await expect(person(undefined)).rejects.toThrow(ROBOT_MSG); answer({ success: false, "error-codes": ["invalid-input-response"] }); await expect(person("x")).rejects.toThrow(ROBOT_MSG); });
it("deja pasar a una persona", async () => { answer({ success: true }); await expect(person("ok")).resolves.toBeUndefined(); });
it("si Cloudflare se cae, el restaurante puede entrar", async () => { answer({}, 503); await expect(person("x")).resolves.toBeUndefined(); });
it("avisa cuando la clave secreta está mal", async () => { answer({ success: false, "error-codes": ["invalid-input-secret"] }); await expect(person("x")).rejects.toThrow(/clave/); });
