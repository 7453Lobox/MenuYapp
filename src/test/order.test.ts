import { describe, expect, it } from "vitest";
import { MENU, PROTEIN_OPTIONS, RICE_OPTIONS, SIDE_OPTIONS, priceFor, sideLabel } from "@/data/menu";
import { buildMessage, cartTotal, checkoutSchema, lineChoices, lineKey, lineName, type CartLine } from "@/lib/order";

const costeno: CartLine = { key: "k", itemId: "arroces-costeno", name: "Costeño", size: "Grande", basePrice: 48000, qty: 2, addons: [] };
const ejecutivo: CartLine = {
  key: "e", itemId: "ejecutivos-ejecutivo-happy-de-la-casa", name: "Ejecutivo Happy de la Casa", size: "", basePrice: 22000, qty: 1, addons: [],
  sauces: ["Antioqueño"], friesSauces: ["Pollo Mielmostaza"],
};
const limonada: CartLine = { key: "l", itemId: "bebidas-limonada", name: "Limonada", basePrice: 7000, qty: 1, addons: [] };

describe("carta Happy Wok", () => {
  it("tiene la carta impresa completa: 46 platos y bebidas", () => {
    expect(MENU.reduce((s, c) => s + c.items.length, 0)).toBe(46);
    expect(MENU.find((c) => c.id === "arroces")!.items).toHaveLength(13);
    expect(MENU.flatMap((c) => c.items).some((i) => /punta gorda/i.test(i.name))).toBe(false);
  });
  it("los ids de platos son únicos", () => {
    const ids = MENU.flatMap((c) => c.items.map((i) => i.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("usa el precio Grande solo cuando el plato tiene dos tamaños", () => {
    const full = MENU.find((c) => c.id === "arroces")!.items.find((i) => i.name === "Arroz Happy Wok Full")!;
    expect(priceFor(full, "Medio")).toBe(39000);
    expect(priceFor(full, "Grande")).toBe(52000);
    expect(priceFor({ price: 18000 }, "Grande")).toBe(18000);
  });
  it("ofrece los arroces y acompañantes del ejecutivo", () => {
    expect(RICE_OPTIONS).toHaveLength(4);
    expect(SIDE_OPTIONS).toHaveLength(7);
    expect(PROTEIN_OPTIONS).toEqual(["Pollo", "Cerdo"]);
    expect(sideLabel("Mielmostaza", "Pollo")).toBe("Pollo Mielmostaza");
    expect(sideLabel("Lo Mein", "Cerdo")).toBe("Lo Mein de Cerdo");
  });
});

describe("pedido", () => {
  it("suma por unidad y cantidad", () => {
    expect(cartTotal([costeno, ejecutivo, limonada])).toBe(48000 * 2 + 22000 + 7000);
  });
  it("separa el mismo plato en tamaños distintos y agrupa la misma elección", () => {
    expect(lineKey("x", [], [], [], "", "Medio")).not.toBe(lineKey("x", [], [], [], "", "Grande"));
    expect(lineKey("x", [], ["a"], ["b"])).toBe(lineKey("x", [], ["a"], ["b"]));
  });
  it("nombra el tamaño y la elección del ejecutivo", () => {
    expect(lineName(costeno)).toBe("Costeño · Grande");
    expect(lineName(limonada)).toBe("Limonada");
    expect(lineChoices(ejecutivo)).toBe("Arroz Antioqueño + Pollo Mielmostaza");
  });
  it("exige dirección para domicilio", () => {
    const r = checkoutSchema.safeParse({ name: "Ana", phone: "3001234567", delivery: "domicilio", address: "", payment: "Nequi" });
    expect(r.success).toBe(false);
  });
  it("mesa exige número y sale en el mensaje", () => {
    expect(checkoutSchema.safeParse({ name: "Ana", phone: "3001234567", delivery: "mesa", payment: "Nequi" }).success).toBe(false);
    const c = checkoutSchema.parse({ name: "Ana", phone: "3001234567", delivery: "mesa", table: "4", payment: "Nequi" });
    expect(buildMessage([limonada], c, "Barranquilla")).toContain("Mesa: 4");
  });
  it("el mensaje lleva tamaño, elecciones y total", () => {
    const c = checkoutSchema.parse({ name: "Ana", phone: "3001234567", delivery: "recoger", payment: "Efectivo" });
    const m = buildMessage([costeno, ejecutivo, limonada], c, "Barranquilla - Atlántico", new Date(2026, 0, 1, 20, 33));
    expect(m.startsWith("¡Hola Happy Wok! 🥘\nSoy *Ana*\nQuiero hacer este pedido:\n\n*PEDIDO DETALLADO\n===========================\n\n")).toBe(true);
    expect(m).toContain("* 2x Costeño · Grande ($48.000)");
    expect(m).toContain("   - Arroz: Antioqueño");
    expect(m).toContain("   - Acompañante: Pollo Mielmostaza");
    expect(m).toContain("TOTAL: $125.000*");
    expect(m).toContain("Hora: 20:33");
    expect(m).not.toContain("Sede:");
    expect(m).toContain("Forma de pago: EFECTIVO");
    expect(m).not.toContain("ORDEN N°");
  });
});
