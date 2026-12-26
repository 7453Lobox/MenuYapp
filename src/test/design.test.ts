import { describe, expect, it } from "vitest";
import { inPlan, lookCss, newDesign, normalizeDesign, PALETTES, resolveLook, surprise, VARIANTS, variantsOf, type Plan } from "@/templates/design";
import { ratio, template, templateCss, TEMPLATES } from "@/templates/registry";

describe("diseños", () => {
  it("cada categoría tiene seis plantillas con nombre propio", () => {
    for (const t of TEMPLATES) expect(variantsOf(t.id)).toHaveLength(6);
    expect(new Set(VARIANTS.map((v) => v.id)).size).toBe(60);
    expect(new Set(VARIANTS.map((v) => v.name)).size).toBe(60);
  });
  it("sin diseño, todo queda exactamente como estaba", () => {
    for (const t of TEMPLATES) for (const own of [{}, { primary: "#F9C80E", accent: "#112233" }]) {
      const l = resolveLook(t.id, null, own);
      expect(l).toMatchObject({ plain: true, list: t.list, cats: "banner", head: "center", deco: "points", logo: "none", all: false });
      expect(lookCss(l)).toBe(templateCss(template(t.id), own));
    }
  });
  it("todas las plantillas y paletas se leen bien", () => {
    const looks = [...VARIANTS.filter((v) => v.pal).map((v) => resolveLook(v.tpl, newDesign(v.id))), ...PALETTES.map((p) => resolveLook("brasa", { ...newDesign("brasa"), pal: p.id }))];
    for (const l of looks) {
      const v = l.t.vars, id = `${l.v.id}/${l.design?.pal}`;
      for (const bg of [v.bg, v.card]) { expect(ratio(v.fg, bg), id).toBeGreaterThanOrEqual(4.5); expect(ratio(v.muted, bg), id).toBeGreaterThanOrEqual(4.5); expect(ratio(l.accentText, bg), id).toBeGreaterThanOrEqual(4.5); }
      expect(ratio(v.ink, v.inkFg), id).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v.primary, v.bg), id).toBeGreaterThanOrEqual(1.7);
    }
  });
  it("corrige colores imposibles y botones invisibles", () => {
    const l = resolveLook("brasa", { ...newDesign("brasa-carbon"), bg: "#FFFFFF", fg: "#FFFFFF", title: "#FEFEFE" });
    expect(ratio(l.t.vars.fg, "#FFFFFF")).toBeGreaterThanOrEqual(4.5); expect(ratio(l.title, "#FFFFFF")).toBeGreaterThanOrEqual(3);
    expect(resolveLook("street", newDesign("street-carrito"), { primary: "#C8201D" }).t.vars.primary).toBe("#FFD23F");
  });
  it("claro y oscuro cambian de verdad el fondo", () => {
    expect(resolveLook("cafe", { ...newDesign("cafe-menta"), mode: "dark" }).t.scheme).toBe("dark");
    expect(resolveLook("brasa", { ...newDesign("brasa"), mode: "light" }).t.scheme).toBe("light");
  });
  it("lo desconocido no entra: nada de estilos ni códigos metidos a mano", () => {
    expect(normalizeDesign(null)).toBeNull(); expect(normalizeDesign({ v: "otra" })).toBeNull();
    const d = normalizeDesign({ ...newDesign("cafe-menta"), bg: "red;}body{display:none", font: "constructor", list: "toString", pal: "x", show: { search: "no", wa: true, extra: true } });
    expect(d).toEqual({ ...newDesign("cafe-menta"), show: { wa: true } });
  });
  it("«Sorpréndeme» siempre da un diseño válido", () => { for (let i = 0; i < 200; i++) { const d = surprise(); expect(normalizeDesign(d)).toEqual(d); } });
  it("los horarios programados cruzan la medianoche y respetan fechas", () => {
    const p: Plan = { id: "a", saved: "s", on: true, days: [5], from: "18:00", to: "02:00", start: "", end: "" };
    expect(inPlan(p, "2026-01-02", 5, "19:00")).toBe(true); expect(inPlan(p, "2026-01-03", 6, "01:30")).toBe(true); expect(inPlan(p, "2026-01-02", 5, "01:30")).toBe(false);
    const n: Plan = { ...p, days: [0, 1, 2, 3, 4, 5, 6], from: "00:00", to: "00:00", start: "2026-12-01", end: "2026-12-31" };
    expect(inPlan(n, "2026-12-31", 4, "23:59")).toBe(true); expect(inPlan(n, "2027-01-01", 5, "00:00")).toBe(false); expect(inPlan({ ...n, on: false }, "2026-12-10", 4, "10:00")).toBe(false);
  });
});
