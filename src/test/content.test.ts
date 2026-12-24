import { describe, expect, it } from "vitest";
import { DEFAULT_CONTENT, fillText, listText, normalizeContent, richParts } from "@/lib/content";
import { DEFAULT_BRAND, handle, instagramError, normalizeBrand } from "@/lib/brand";
import { orderCode, parseCode } from "@/lib/pos";
import { TEMPLATES } from "@/templates/registry";

describe("contenido de la página", () => {
  it("sin nada guardado usa los textos de la plantilla elegida", () => {
    expect(normalizeContent(null)).toEqual(DEFAULT_CONTENT);
    expect(normalizeContent({ texts: { heroLead: "  ", featTitle: "Lo nuestro" }, prefix: "12" }).texts.featTitle).toBe("Lo nuestro");
    expect(normalizeContent({ texts: { heroLead: "  " } }).texts.heroLead).toBe(DEFAULT_CONTENT.texts.heroLead);
    for (const t of TEMPLATES) { const c = normalizeContent(null, t.id); expect(Object.values(c.texts).every(Boolean)).toBe(true); expect(c.photos.hero).toMatch(/^\/t\//); }
  });
  it("llena los datos de la marca y separa formato y listas", () => {
    const b = { ...DEFAULT_BRAND, name: "La Brasa", city: "Medellín", whatsapp: "573001234567" };
    expect(fillText("Pide en {nombre}, {ciudad}: {telefono} {otro}", b)).toBe("Pide en La Brasa, Medellín: 300 123 4567 {otro}");
    expect(richParts("Hola **a** y *b*\nfin")).toEqual([{ t: "text", v: "Hola " }, { t: "b", v: "a" }, { t: "text", v: " y " }, { t: "em", v: "b" }, { t: "br" }, { t: "text", v: "fin" }]);
    expect(listText("a, b,, c ")).toEqual(["a", "b", "c"]);
  });
  it("usa solo fotos propias y guarda el orden de las secciones", () => {
    const c = normalizeContent({ photos: { hero: "/api/media/3/abc", step1: "https://malo.com/x.png" }, sections: [{ id: "visit", on: false }, { id: "visit", on: true }, { id: "nada", on: true }] });
    expect(c.photos.hero).toBe("/api/media/3/abc");
    expect(c.photos.step1).toBe(DEFAULT_CONTENT.photos.step1);
    expect(c.sections[0]).toEqual({ id: "visit", on: false });
    expect(c.sections).toHaveLength(7);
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
    for (const v of ["", "@mirestaurante", "mirestaurante", "https://www.instagram.com/mirestaurante/?hl=es", "instagram.com/mirestaurante"]) expect(instagramError(v)).toBe("");
    for (const v of ["https://facebook.com/x", "https://instagram.com.evil.com/x", "https://www.instagram.com/p/abc/", "dos palabras"]) expect(instagramError(v)).not.toBe("");
    expect(handle("instagram.com/mirestaurante")).toBe("mirestaurante");
  });
  it("viene activado, con invitación", () => {
    expect(normalizeBrand({})).toMatchObject({ igQr: true, igText: "¡Síguenos en Instagram!" });
    expect(normalizeBrand({ igQr: false, igText: "" })).toMatchObject({ igQr: false, igText: "¡Síguenos en Instagram!" });
  });
});
