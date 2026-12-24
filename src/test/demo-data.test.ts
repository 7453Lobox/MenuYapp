import { describe, expect, it } from "vitest";
import { MENU, RICE_OPTIONS } from "@/data/menu";
import { demoCost, demoOrders } from "@/lib/demo-data";
import { checkoutSchema } from "@/lib/order";

const end = new Date("2026-12-18T23:00:00Z");
const orders = demoOrders(MENU, { days: 60, end, seed: 7 });

describe("datos de prueba", () => {
  it("cubre 60 días con volumen realista", () => {
    expect(orders.length).toBeGreaterThan(500);
    expect(orders.length).toBeLessThan(1200);
    const days = new Set(orders.map((o) => o.createdAt.toISOString().slice(0, 10)));
    expect(days.size).toBeGreaterThanOrEqual(59);
    expect(orders.every((o) => o.createdAt <= end)).toBe(true);
  });
  it("es reproducible con la misma semilla", () => {
    expect(demoOrders(MENU, { days: 10, end, seed: 3 })).toEqual(demoOrders(MENU, { days: 10, end, seed: 3 }));
  });
  it("respeta el horario de 10 a. m. a 8 p. m. de Barranquilla", () => {
    for (const o of orders) {
      const h = (o.createdAt.getUTCHours() + 24 - 5) % 24;
      expect(h).toBeGreaterThanOrEqual(10);
      expect(h).toBeLessThan(20);
    }
  });
  it("cuadra totales, precios y elecciones del ejecutivo", () => {
    const prices = new Map(MENU.flatMap((c) => c.items.flatMap((i) => [[i.id, i.price], ...(i.priceLarge ? [[`${i.id}@grande`, i.priceLarge]] : [])] as [string, number][])));
    for (const o of orders) {
      expect(o.total).toBe(o.lines.reduce((s, l) => s + l.lineTotal, 0));
      for (const l of o.lines) {
        expect(l.unitBasePrice).toBe(prices.get(l.itemId));
        expect(l.unitCost).toBeLessThan(l.unitBasePrice);
        if (l.itemId === "ejecutivos-ejecutivo-happy-de-la-casa") { expect(RICE_OPTIONS).toContain(l.sauces[0]); expect(l.friesSauces).toHaveLength(1); }
      }
      expect(checkoutSchema.safeParse({ name: o.name, phone: o.phone, delivery: o.delivery, table: o.table, address: o.address, payment: o.payment }).success).toBe(true);
    }
  });
  it("tiene costo estable por plato", () => {
    expect(demoCost("arroces-costeno", 35000)).toBe(demoCost("arroces-costeno", 35000));
  });
});
