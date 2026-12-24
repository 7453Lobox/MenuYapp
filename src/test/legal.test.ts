import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND, normalizeBrand } from "@/lib/brand";
import { DEFAULT_LEGAL, fillLegal, isLegalSlug, LEGAL_SLUGS, LEGAL_TEXTS, legalBlocks, legalMissing, legalParts, normalizeLegal } from "@/lib/legal";

const full = { ...DEFAULT_LEGAL, coverage: "Norte", time: "40 minutos" };
const brand = normalizeBrand({ legalName: "Ana Pérez", nit: "900123456-7", email: "a@b.co", notify: "Calle 1" });
describe("páginas legales", () => {
  it("son seis y vienen activas", () => {
    expect(LEGAL_SLUGS).toHaveLength(6);
    expect(normalizeLegal(null)).toEqual(DEFAULT_LEGAL);
    expect(isLegalSlug("terminos")).toBe(true);
    expect(isLegalSlug("constructor")).toBe(false);
  });
  it.each(LEGAL_SLUGS)("%s: sin huecos, con y sin los datos del responsable", (k) => {
    for (const [l, b0] of [[DEFAULT_LEGAL, DEFAULT_BRAND], [full, brand]] as const) {
      const t = fillLegal(LEGAL_TEXTS[k], l, b0, "sitio.co");
      expect(t).not.toMatch(/[{}]|undefined|null/);
      expect(t).not.toMatch(/: \.$/m);
      const b = legalBlocks(t);
      expect(b.length).toBeGreaterThan(5);
      b.forEach((x, i) => { if (x.t === "h") expect(b[i + 1]?.t).not.toBe("h"); });
    }
  });
  it("omite la línea del dato que falta y lo reporta", () => {
    const t = fillLegal(LEGAL_TEXTS.datos, DEFAULT_LEGAL, DEFAULT_BRAND, "sitio.co");
    expect(t).toContain("Responsable: Mi restaurante");
    expect(t).not.toContain("NIT");
    expect(fillLegal(LEGAL_TEXTS.datos, full, brand, "sitio.co")).toMatch(/Responsable: Ana Pérez\n- NIT o cédula: 900123456-7/);
    expect(legalMissing(DEFAULT_BRAND)).toHaveLength(4);
    expect(legalMissing(brand)).toEqual([]);
  });
  it("guarda solo los textos cambiados y descarta datos no válidos", () => {
    const l = normalizeLegal({ on: false, holder: "Otro", since: "2026-02-31", texts: { terminos: LEGAL_TEXTS.terminos, cookies: "Hola\r\nmundo", otro: "x" } });
    expect(l).toMatchObject({ on: false, since: DEFAULT_LEGAL.since, texts: { cookies: "Hola\nmundo" } });
    expect(l).not.toHaveProperty("holder");
    expect(normalizeBrand({ nit: "abc", email: "x" })).toMatchObject({ nit: "", email: "" });
    expect(Object.keys(l.texts)).toEqual(["cookies"]);
  });
  it("solo enlaza https y páginas propias", () => {
    expect(legalParts("Ve a [SIC](https://www.sic.gov.co) o [datos](/legal/datos)").filter((p) => p.t === "a")).toHaveLength(2);
    for (const bad of ["[x](javascript:alert(1))", "[x](//malo.com)", "[x](http://a.co)"]) expect(legalParts(bad).some((p) => p.t === "a")).toBe(false);
  });
});
