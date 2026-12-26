// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { person, ROBOT_MSG, robotKey, robotWrong } from "@/lib/robot.server";

const answer = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
beforeEach(() => { vi.stubEnv("TURNSTILE_SITE_KEY", "0x4AAAAAAASitioDePrueba1"); vi.stubEnv("TURNSTILE_SECRET_KEY", "0x4AAAAAAASecretaDePrueba1"); vi.spyOn(console, "error").mockImplementation(() => undefined); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it("sin las dos claves no estorba", async () => { vi.stubEnv("TURNSTILE_SECRET_KEY", ""); expect(robotKey()).toBe(""); await expect(person(undefined)).resolves.toBeUndefined(); });
it("si pegan otra cosa en las claves, no deja a nadie por fuera y lo avisa", async () => { vi.stubEnv("TURNSTILE_SITE_KEY", "https://ejemplo.r2.cloudflarestorage.com/copias"); expect(robotKey()).toBe(""); expect(robotWrong()).toBe(true); await expect(person(undefined)).resolves.toBeUndefined(); });
it("frena a quien no trae prueba o la trae falsa", async () => { await expect(person(undefined)).rejects.toThrow(ROBOT_MSG); answer({ success: false, "error-codes": ["invalid-input-response"] }); await expect(person("x")).rejects.toThrow(ROBOT_MSG); });
it("deja pasar a una persona", async () => { answer({ success: true }); await expect(person("ok")).resolves.toBeUndefined(); });
it("si Cloudflare se cae, el restaurante puede entrar", async () => { answer({}, 503); await expect(person("x")).resolves.toBeUndefined(); });
it("avisa cuando la clave secreta está mal", async () => { answer({ success: false, "error-codes": ["invalid-input-secret"] }); await expect(person("x")).rejects.toThrow(/clave/); });
