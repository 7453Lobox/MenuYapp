import { beforeEach, describe, expect, it } from "vitest";
import { allowed, CONSENT_KEY, parseConsent, readConsent, saveConsent, setConsentRequired } from "@/lib/consent";
import { addSent, appLink, handoff, parseSent } from "@/lib/wa-handoff";
import { brandInfo, DEFAULT_BRAND } from "@/lib/brand";

describe("cookies", () => {
  beforeEach(() => { localStorage.clear(); setConsentRequired(true); });
  it("sin decisión no se permite nada opcional", () => {
    expect(readConsent()).toBeNull();
    expect(allowed("prefs") || allowed("client")).toBe(false);
  });
  it("rechazar borra lo guardado y conserva el carrito", () => {
    localStorage.setItem("my:app:theme", "dark"); localStorage.setItem("my:app:client", "{}"); localStorage.setItem("my:app:cart", "[1]");
    saveConsent({ prefs: true, client: false });
    expect([localStorage.getItem("my:app:theme"), localStorage.getItem("my:app:client")]).toEqual(["dark", null]);
    expect([allowed("prefs"), allowed("client")]).toEqual([true, false]);
    saveConsent({ prefs: false, client: false });
    expect(localStorage.getItem("my:app:theme")).toBeNull();
    expect(localStorage.getItem("my:app:cart")).toBe("[1]");
  });
  it("vuelve a preguntar a los 12 meses o si la decisión no es válida", () => {
    saveConsent({ prefs: true, client: true });
    const raw = localStorage.getItem(CONSENT_KEY);
    expect(parseConsent(raw, Date.now() + 364 * 86_400_000)).not.toBeNull();
    expect(parseConsent(raw, Date.now() + 366 * 86_400_000)).toBeNull();
    expect(parseConsent("{mal")).toBeNull();
    expect(parseConsent('{"v":0,"at":1}')).toBeNull();
  });
  it("con lo legal apagado funciona como antes", () => { setConsentRequired(false); expect(allowed("client")).toBe(true); });
});
describe("paso a WhatsApp", () => {
  const url = brandInfo({ ...DEFAULT_BRAND, whatsapp: "573001234567" }).wa("Hola & chao");
  it("elige la forma según el equipo", () => {
    expect(handoff({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140" })).toBe("tab");
    expect(handoff({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari" })).toBe("app");
    expect(handoff({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 })).toBe("app");
    expect(handoff({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 })).toBe("tab");
    expect(handoff({ userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile" })).toBe("link");
    expect(handoff({ userAgent: "Mozilla/5.0 (iPhone) Instagram 350.0" })).toBe("link");
  });
  it("el enlace de la app conserva número y mensaje", () => expect(appLink(url)).toBe("whatsapp://send?phone=573001234567&text=Hola%20%26%20chao"));
  it("el aviso del pedido caduca y solo acepta enlaces de WhatsApp", () => {
    const at = 1_000_000;
    expect(parseSent(JSON.stringify({ code: "HW-1", url, at }), at + 1000)[0]?.code).toBe("HW-1");
    expect(parseSent(JSON.stringify({ code: "HW-1", url, at }), at + 20 * 3_600_000)).toHaveLength(1);
    expect(parseSent(JSON.stringify({ code: "HW-1", url, at }), at + 25 * 3_600_000)).toEqual([]);
    expect(parseSent(JSON.stringify({ code: "HW-1", url: "https://malo.com", at }), at)).toEqual([]);
    expect(parseSent("1")).toEqual([]);
    const two = addSent(parseSent(JSON.stringify({ code: "HW-1", url, at }), at), { code: "HW-2", url, at: at + 5, token: "902053d2-f449-4759-891d-c3a4e176af4e" });
    expect(parseSent(JSON.stringify(two), at + 9).map((o) => o.code)).toEqual(["HW-2", "HW-1"]);
  });
});
