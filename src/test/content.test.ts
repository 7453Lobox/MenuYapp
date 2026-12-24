import { describe, expect, it } from "vitest";
import { cleanDomain, CONTENT_TEXTS, DEFAULT_CONTENT, fillText, listText, normalizeContent, photoUrl, richParts } from "@/lib/content";
import { DEFAULT_BRAND, handle, instagramError, normalizeBrand } from "@/lib/brand";
import { orderCode, parseCode } from "@/lib/pos";
import { defaultQrUrl, resolveQrUrl } from "@/lib/qr-url";

describe("contenido de la landing", () => {
  it("sin nada guardado usa los textos originales", () => {
    expect(normalizeContent(null)).toEqual(DEFAULT_CONTENT);
    expect(normalizeContent({ texts: { heroLead: "  ", railTitle: "Nuestros arroces" }, domain: "mal", prefix: "12" })).toEqual({ ...DEFAULT_CONTENT, texts: { ...CONTENT_TEXTS, railTitle: "Nuestros arroces" } });
  });
  it("llena los datos de la marca y separa formato y listas", () => {
    expect(fillText("Pide en {nombre}, {ciudad}: {telefono} {otro}", DEFAULT_BRAND)).toBe("Pide en Happy Wok, Barranquilla: 320 305 6948 {otro}");
    expect(richParts("Hola **a** y *b*\nfin")).toEqual([{ t: "text", v: "Hola " }, { t: "b", v: "a" }, { t: "text", v: " y " }, { t: "em", v: "b" }, { t: "br" }, { t: "text", v: "fin" }]);
    expect(listText("a, b,, c ")).toEqual(["a", "b", "c"]);
  });
  it("limpia el dominio y arma los enlaces", () => {
    expect(cleanDomain(" https://Mi-Sitio.co/carta?x=1 ")).toBe("mi-sitio.co");
    expect(defaultQrUrl("mi-sitio.co")).toBe("https://mi-sitio.co/carta");
    expect(resolveQrUrl("/carta", undefined, "mi-sitio.co")).toEqual({ ok: true, url: "https://mi-sitio.co/carta" });
    expect(resolveQrUrl("https://happywok.xatrix.co", undefined, "mi-sitio.co").ok).toBe(false);
  });
  it("usa la foto subida solo con una versión válida", () => {
    const c = normalizeContent({ photos: { hero: "0123456789ab", step1: "../x" } });
    expect(photoUrl(c, "hero", "/a.webp")).toBe("/api/site-photo?slot=hero&v=0123456789ab");
    expect(photoUrl(c, "step1", "/a.webp")).toBe("/a.webp");
  });
});
describe("prefijo de los pedidos", () => {
  it("cambia en los nuevos y se leen los de cualquier prefijo", () => {
    expect(orderCode(142, "WOKS")).toBe("WOKS-0142");
    expect(orderCode(9999999, "WOKS").length).toBeLessThanOrEqual(12);
    for (const s of ["142", "woks0142", "#WOKS-0142", "HW-0142"]) expect(parseCode(s)).toBe(142);
    expect(parseCode("LARGO-0142")).toBeNull();
  });
  it("recuerda los prefijos anteriores sin repetir el actual", () => {
    expect(normalizeContent({ prefix: "BB", oldPrefixes: ["HW", "BB", "HW", "x"] }).oldPrefixes).toEqual(["HW"]);
  });
});
describe("Instagram", () => {
  it("acepta usuario o enlace del perfil y rechaza otros sitios", () => {
    for (const v of ["", "@happywokcol", "happywokcol", "https://www.instagram.com/happywokcol/?hl=es", "instagram.com/happywokcol"]) expect(instagramError(v)).toBe("");
    for (const v of ["https://facebook.com/x", "https://instagram.com.evil.com/x", "https://www.instagram.com/p/abc/", "dos palabras"]) expect(instagramError(v)).not.toBe("");
    expect(handle("instagram.com/happywokcol")).toBe("happywokcol");
  });
  it("viene activado, con invitación", () => {
    expect(normalizeBrand({})).toMatchObject({ igQr: true, igText: "¡Síguenos en Instagram!" });
    expect(normalizeBrand({ igQr: false, igText: "" })).toMatchObject({ igQr: false, igText: "¡Síguenos en Instagram!" });
  });
});
