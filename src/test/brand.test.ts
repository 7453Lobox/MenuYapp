import { describe, expect, it } from "vitest";
import { brandFrom, brandInfo, brandWarnings, contrast, daysLabel, DEFAULT_BRAND, handle, normalizeBrand, sloganLines, waDigits } from "@/lib/brand";
import { template, templateCss } from "@/templates/registry";
import { buildMessage, type Checkout } from "@/lib/order";

describe("Marca del restaurante", () => {
  it("sin nada guardado usa valores neutros y no inventa datos", () => {
    expect(normalizeBrand(null)).toEqual(DEFAULT_BRAND);
    const i = brandInfo(DEFAULT_BRAND);
    expect(i.hours).toBe("Todos los días · 10:00 a. m. – 8:00 p. m.");
    expect(i.hoursShort).toBe("10 a. m. – 8 p. m.");
    expect(DEFAULT_BRAND.whatsapp + DEFAULT_BRAND.address + DEFAULT_BRAND.nit).toBe("");
    expect(brandInfo({ ...DEFAULT_BRAND, whatsapp: "573001234567" }).phone).toBe("300 123 4567");
    expect(sloganLines("Sabemos lo que te hará feliz")).toEqual(["Sabemos lo", "que te hará", "feliz."]);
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
    const css = templateCss(template("brasa"), { primary: "#F9C80E" });
    expect(css).toContain("--primary-foreground:#141110");
    expect(brandWarnings(DEFAULT_BRAND)).toEqual([]);
  });
  it("el mensaje de WhatsApp usa la marca del restaurante", () => {
    const b = normalizeBrand({ name: "La Brasa", slogan: "Carbón de verdad" });
    expect(brandFrom([{ loaderData: { brand: b } }]).name).toBe("La Brasa");
    const c: Checkout = { name: "Ana", phone: "3001234567", delivery: "recoger", table: "", address: "", payment: "Nequi", cashWith: "", notes: "", branch: "" };
    expect(buildMessage([], c, new Date(), { brand: b, code: "LB-0001" }).startsWith("*Pedido #LB-0001* · La Brasa")).toBe(true);
  });
});
