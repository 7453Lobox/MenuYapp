import { describe, expect, it } from "vitest";
import { brandCss, brandFrom, brandInfo, brandLogoUrl, brandWarnings, contrast, daysLabel, DEFAULT_BRAND, handle, normalizeBrand, sloganLines, waDigits } from "@/lib/brand";
import { buildMessage, type Checkout } from "@/lib/order";

describe("Marca del restaurante", () => {
  it("sin nada guardado se ve como siempre", () => {
    expect(normalizeBrand(null)).toEqual(DEFAULT_BRAND);
    expect(brandCss(DEFAULT_BRAND)).toBe("");
    const i = brandInfo(DEFAULT_BRAND);
    expect(i.hours).toBe("Todos los días · 10:00 a. m. – 8:00 p. m.");
    expect(i.hoursShort).toBe("10 a. m. – 8 p. m.");
    expect(i.phone).toBe("320 305 6948");
    expect(i.title).toBe("Happy Wok · Arroces al wok y asados en Barranquilla");
    expect(i.instagram).toBe("https://www.instagram.com/happywokcol/");
    expect(sloganLines(DEFAULT_BRAND.slogan)).toEqual(["Sabemos lo", "que te hará", "feliz."]);
  });
  it("descarta datos inválidos o peligrosos", () => {
    const b = normalizeBrand({ name: " ", primary: "red;}body{display:none", accent: "#12345", mapUrl: "javascript:alert(1)", whatsapp: "abc", days: [9, 2, 2, "x"], open: "25:00", logo: "../x", address: "Calle 1" });
    expect(b).toEqual({ ...DEFAULT_BRAND, address: "Calle 1", days: [2] });
  });
  it("entiende celulares y enlaces de redes", () => {
    expect(waDigits("320 305 6948")).toBe("573203056948");
    expect(waDigits("+34 600 111 222")).toBe("34600111222");
    expect(handle("https://www.instagram.com/mi.local/?hl=es")).toBe("mi.local");
    expect(handle("https://www.tiktok.com/@mi_local")).toBe("mi_local");
    expect(handle("@local")).toBe("local");
  });
  it("días de atención", () => {
    expect(daysLabel([0, 1, 2, 3, 4, 5])).toBe("Lunes a sábado");
    expect(daysLabel([4, 5, 6])).toBe("Viernes a domingo");
    expect(daysLabel([0, 2, 4])).toBe("Lunes, miércoles y viernes");
    expect(daysLabel([6])).toBe("Domingo");
  });
  it("eslogan de una o pocas palabras", () => {
    expect(sloganLines("Delicioso")).toEqual(["Delicioso."]);
    expect(sloganLines("Puro sabor")).toEqual(["Puro", "sabor."]);
  });
  it("los colores propios conservan textos legibles", () => {
    const css = brandCss(normalizeBrand({ primary: "#F9C80E", accent: "#F9C80E" }));
    expect(css).toContain("--primary-foreground:#141110");
    expect(contrast(css.match(/--amber:(#[0-9A-F]{6})/)![1]!, "#F1E8D8")).toBeGreaterThanOrEqual(4.5);
    expect(brandWarnings(normalizeBrand({ primary: "#F9C80E" }))[0]).toMatch(/muy claro/);
    expect(brandWarnings(DEFAULT_BRAND)).toEqual([]);
  });
  it("logo, títulos y mensaje de WhatsApp usan la marca", () => {
    const b = normalizeBrand({ name: "La Brasa", slogan: "Carbón de verdad", logo: "abc123" });
    expect(brandLogoUrl(b, "/x.png")).toBe("/api/brand-logo?v=abc123");
    expect(brandLogoUrl(DEFAULT_BRAND, "/x.png")).toBe("/x.png");
    expect(brandFrom([{ loaderData: { brand: b } }]).name).toBe("La Brasa");
    expect(brandFrom([])).toBe(DEFAULT_BRAND);
    const c: Checkout = { name: "Ana", phone: "3001234567", delivery: "recoger", table: "", address: "", payment: "Nequi", cashWith: "", notes: "" };
    const m = buildMessage([], c, "", new Date(), { brand: b });
    expect(m.startsWith("¡Hola La Brasa! 🥘")).toBe(true);
    expect(m.endsWith("*La Brasa*! Carbón de verdad 😉")).toBe(true);
  });
});
