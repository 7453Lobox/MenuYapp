import { describe, expect, it } from "vitest";
import { fromPrice, itemSchema, needsChoice, pickOptions, publicMenu, variablePrice, type AdminItem, type MenuItem, type Picked } from "@/lib/menu";
import { buildMessage, cartTotal, checkoutSchema, lineKey, lineName, type CartLine } from "@/lib/order";
import { DEFAULT_BRAND } from "@/lib/brand";
import { TEMPLATES } from "@/templates/registry";

const burger: MenuItem = {
  id: "burger", name: "Hamburguesa", price: 20000, options: [
    { id: "tam", name: "Tamaño", kind: "size", min: 1, max: 1, choices: [{ id: "s", name: "Sencilla", price: 20000 }, { id: "d", name: "Doble", price: 28000 }] },
    { id: "pan", name: "Pan", kind: "choice", min: 1, max: 1, choices: [{ id: "br", name: "Brioche", price: 0 }, { id: "pa", name: "Papa", price: 1000, soldOut: true }] },
    { id: "ex", name: "Extras", kind: "choice", min: 0, max: 2, choices: [{ id: "q", name: "Queso", price: 3000 }, { id: "t", name: "Tocineta", price: 4000 }, { id: "h", name: "Huevo", price: 2000 }] },
  ],
};
const water: MenuItem = { id: "agua", name: "Agua", price: 5000, options: [] };
const ok = (ids: [string, string][]): Picked[] => { const r = pickOptions(burger, ids.map(([g, id]) => ({ g, id }))); if (!r.ok) throw new Error(r.error); return r.picked; };
const line = (i: MenuItem, base: number, qty: number, options: Picked[] = [], note = ""): CartLine => ({ key: lineKey(i.id, options, note), itemId: i.id, name: i.name, basePrice: base, qty, options, note });

describe("opciones de los platos", () => {
  it("el tamaño reemplaza el precio y los extras suman", () => {
    const picked = ok([["tam", "d"], ["pan", "br"], ["ex", "q"], ["ex", "t"]]);
    expect(cartTotal([line(burger, 28000, 2, picked), line(water, 5000, 1)])).toBe((28000 + 7000) * 2 + 5000);
  });
  it("rechaza lo que falta, sobra, está agotado o no existe", () => {
    const err = (ids: [string, string][]) => { const r = pickOptions(burger, ids.map(([g, id]) => ({ g, id }))); return r.ok ? "" : r.error; };
    expect(err([["pan", "br"]])).toMatch(/tamaño/i);
    expect(err([["tam", "s"]])).toMatch(/pan/i);
    expect(err([["tam", "s"], ["pan", "pa"]])).toMatch(/agotado/);
    expect(err([["tam", "s"], ["pan", "br"], ["ex", "q"], ["ex", "t"], ["ex", "h"]])).toMatch(/máximo 2/);
    expect(err([["tam", "s"], ["tam", "d"], ["pan", "br"]])).toMatch(/máximo 1/);
    expect(err([["tam", "s"], ["pan", "zzz"]])).toMatch(/cambiaron/);
    expect(err([["otro", "s"]])).toMatch(/cambiaron/);
  });
  it("muestra el precio desde", () => {
    expect(fromPrice(burger)).toBe(20000);
    expect(variablePrice(burger)).toBe(true);
    expect(needsChoice(burger)).toBe(true);
    expect(needsChoice(water)).toBe(false);
  });
  it("la carta pública no muestra costos ni platos ocultos", () => {
    const base: AdminItem = { ...burger, categoryId: "c", visible: true, soldOut: false, sort: 0, cost: 9000, options: [{ ...burger.options[0]!, choices: [{ id: "s", name: "Sencilla", price: 20000, cost: 7777 }] }] };
    const menu = publicMenu({ categories: [{ id: "c", name: "C", visible: true, sort: 0 }, { id: "x", name: "X", visible: false, sort: 1 }], items: [base, { ...base, id: "oculto", visible: false }, { ...base, id: "x1", categoryId: "x" }] });
    expect(menu).toHaveLength(1);
    expect(menu[0]!.items.map((i) => i.id)).toEqual(["burger"]);
    expect(JSON.stringify(menu)).not.toMatch(/cost|7777|9000/);
  });
});

describe("plantillas", () => {
  it("cada una trae una carta válida, con ids únicos y opciones correctas", () => {
    expect(TEMPLATES.length).toBe(10);
    for (const t of TEMPLATES) {
      const items = t.menu.flatMap((c) => c.items.map((i) => ({ ...i, categoryId: c.id })));
      expect(items.length).toBeGreaterThan(5);
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
      for (const i of items) { const r = itemSchema.safeParse({ ...i, options: i.options ?? [], visible: true, soldOut: false, sort: 0 }); expect(r.success, `${t.id}/${i.id}`).toBe(true); }
    }
  });
});

describe("pedido", () => {
  const base = { name: "Ana", phone: "3001234567", payment: "Efectivo" } as const;
  it("agrupa la misma elección sin importar el orden y separa las distintas", () => {
    const a = ok([["tam", "d"], ["pan", "br"], ["ex", "q"], ["ex", "t"]]), b = ok([["ex", "t"], ["ex", "q"], ["pan", "br"], ["tam", "d"]]);
    expect(lineKey("x", a)).toBe(lineKey("x", [...b].reverse()));
    expect(lineKey("x", a)).not.toBe(lineKey("x", ok([["tam", "s"], ["pan", "br"]])));
    expect(lineKey("x", a, "sin sal")).not.toBe(lineKey("x", a));
  });
  it("nombra el tamaño", () => {
    expect(lineName(line(burger, 28000, 1, ok([["tam", "d"], ["pan", "br"]])))).toBe("Hamburguesa · Doble");
    expect(lineName(line(water, 5000, 1))).toBe("Agua");
  });
  it("exige dirección para domicilio y número para mesa", () => {
    expect(checkoutSchema.safeParse({ ...base, delivery: "domicilio", address: "" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, delivery: "mesa" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, delivery: "mesa", table: "4" }).success).toBe(true);
  });
  it("la comanda lleva elecciones, total, propina y hora, sin formato inyectado", () => {
    const c = checkoutSchema.parse({ ...base, name: "Ana *Pérez*", delivery: "mesa", table: "4", cashWith: "100.000" });
    const m = buildMessage([line(burger, 28000, 2, ok([["tam", "d"], ["pan", "br"], ["ex", "q"]]), "sin <b>cebolla</b>"), line(water, 5000, 1)], c, new Date(2026, 0, 1, 20, 33), { code: "MY-0142", tip: 6000, tipPercent: 10, brand: { ...DEFAULT_BRAND, name: "La Brasa" } });
    expect(m).toContain("*Pedido #MY-0142* · La Brasa");
    expect(m).toContain("Mesa 4");
    expect(m).toContain("*2 x Hamburguesa · Doble*");
    expect(m).toContain("Pan: Brioche");
    expect(m).toContain("Extras: Queso (+$3.000)");
    expect(m).toContain("TOTAL: $73.000");
    expect(m).toContain("20:33");
    expect(m).toContain("Ana Pérez");
    expect(m).not.toContain("<b>");
  });
});
