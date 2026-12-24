import { describe, expect, it } from "vitest";
import { demoCost, demoOrders } from "@/lib/demo-data";
import type { Category } from "@/lib/menu";
import { checkoutSchema } from "@/lib/order";
import { template } from "@/templates/registry";

const MENU: Category[] = template("street").menu.map((c) => ({ ...c, items: c.items.map((i) => ({ ...i, options: i.options ?? [] })) }));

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
  it("cuadra totales y cumple las opciones obligatorias", () => {
    const items = new Map(MENU.flatMap((c) => c.items.map((i) => [i.id, i] as const)));
    for (const o of orders) {
      expect(o.total).toBe(o.lines.reduce((s, l) => s + l.lineTotal, 0));
      for (const l of o.lines) {
        const it = items.get(l.itemId.split("@")[0]!)!;
        expect(it).toBeDefined();
        expect(l.unitCost).toBeLessThan(l.unitBasePrice);
        expect(l.lineTotal).toBe((l.unitBasePrice + l.unitAddonsTotal) * l.quantity);
        for (const g of it.options.filter((x) => x.kind === "choice")) expect(l.options.filter((x) => x.g === g.id).length).toBeGreaterThanOrEqual(g.min);
      }
      expect(checkoutSchema.safeParse({ name: o.name, phone: o.phone, delivery: o.delivery, table: o.table, address: o.address, payment: o.payment }).success).toBe(true);
    }
  });
  it("tiene costo estable por plato", () => {
    expect(demoCost("arroces-costeno", 35000)).toBe(demoCost("arroces-costeno", 35000));
  });
});
