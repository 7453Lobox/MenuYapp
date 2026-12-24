import { beforeEach, describe, expect, it } from "vitest";
import { allowed, CONSENT_KEY, parseConsent, readConsent, saveConsent, setConsentRequired } from "@/lib/consent";
import { appLink, handoff, parseSent } from "@/lib/wa-handoff";
import { brandInfo, DEFAULT_BRAND } from "@/lib/brand";

describe("cookies", () => {
  beforeEach(() => { localStorage.clear(); setConsentRequired(true); });
  it("sin decisión no se permite nada opcional", () => {
    expect(readConsent()).toBeNull();
    expect(allowed("prefs") || allowed("client")).toBe(false);
  });
  it("rechazar borra lo guardado y conserva el carrito", () => {
    localStorage.setItem("hw-theme", "dark"); localStorage.setItem("hw-client", "{}"); localStorage.setItem("hw-cart-v1", "[1]");
    saveConsent({ prefs: true, client: false });
    expect([localStorage.getItem("hw-theme"), localStorage.getItem("hw-client")]).toEqual(["dark", null]);
    expect([allowed("prefs"), allowed("client")]).toEqual([true, false]);
    saveConsent({ prefs: false, client: false });
    expect(localStorage.getItem("hw-theme")).toBeNull();
    expect(localStorage.getItem("hw-cart-v1")).toBe("[1]");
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
  const url = brandInfo(DEFAULT_BRAND).wa("Hola & chao");
  it("elige la forma según el equipo", () => {
    expect(handoff({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140" })).toBe("tab");
    expect(handoff({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari" })).toBe("app");
    expect(handoff({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 })).toBe("app");
    expect(handoff({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 })).toBe("tab");
    expect(handoff({ userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile" })).toBe("link");
    expect(handoff({ userAgent: "Mozilla/5.0 (iPhone) Instagram 350.0" })).toBe("link");
  });
  it("el enlace de la app conserva número y mensaje", () => expect(appLink(url)).toBe("whatsapp://send?phone=573203056948&text=Hola%20%26%20chao"));
  it("el aviso del pedido caduca y solo acepta enlaces de WhatsApp", () => {
    const at = 1_000_000;
    expect(parseSent(JSON.stringify({ code: "HW-1", url, at }), at + 1000)?.code).toBe("HW-1");
    expect(parseSent(JSON.stringify({ code: "HW-1", url, at }), at + 3 * 3_600_000)).toBeNull();
    expect(parseSent(JSON.stringify({ code: "HW-1", url: "https://malo.com", at }), at)).toBeNull();
    expect(parseSent("1")).toBeNull();
  });
});
