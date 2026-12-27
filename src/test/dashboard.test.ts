import { describe, expect, it } from "vitest";
import { menuEngineering, periodRange, summarizeOrders, type DashboardDish, type DashboardOrder, type ItemStat } from "@/lib/dashboard";

const dish: DashboardDish = { id: "arroces-costeno", categoryId: "arroces", name: "Costeño", price: 26000, cost: 11000 };
const order = (status: DashboardOrder["status"], total: number): DashboardOrder => ({
  id: status, customerName: "Cliente", customerPhone: "3001234567", delivery: "domicilio", tableNumber: "", address: "Calle 1",
  payment: "Nequi", cashWith: "", notes: "", status, total, createdAt: "2026-12-14T01:30:00.000Z", confirmedAt: null,
  items: [{ id: status, itemId: dish.id, categoryId: dish.categoryId, name: dish.name, unitBasePrice: 26000, unitCost: 11000, quantity: 1, unitAddonsTotal: 0, lineTotal: total, options: [], note: "" }],
});

describe("Dashboard", () => {
  it("los cancelados no suman en ventas, pero siguen a la vista", () => {
    const stats = summarizeOrders([order("pending", 26000), order("confirmed", 26000), order("cancelled", 26000)], [dish]);
    expect(stats.orders).toBe(2);
    expect(stats.sales).toBe(52000);
    expect(stats.totalUnits).toBe(2);
    expect(stats.payment["Nequi"]).toEqual({ count: 2, amount: 52000 });
    expect(stats.recent).toHaveLength(3);
    expect(stats.ticket).toBe(26000);
    expect(stats.cancelled).toBe(1);
  });

  it("calcula margen solo con unidades que tienen costo", () => {
    const stats = summarizeOrders([order("confirmed", 26000)], [dish, { ...dish, id: "sin", cost: undefined }]);
    expect(stats.margin).toBe(15000);
    expect(stats.knownUnits).toBe(1);
    expect(stats.totalUnits).toBe(1);
  });

  it("usa días de Bogotá, no días UTC", () => {
    const range = periodRange("today", "2026-12-13");
    expect(range.from).toBe("2026-12-13T05:00:00.000Z");
    expect(range.to).toBe("2026-12-14T05:00:00.000Z");
  });

  it("la semana comienza el lunes y el rango personalizado incluye el último día", () => {
    expect(periodRange("week", "2026-12-13").fromDay).toBe("2026-12-07");
    const custom = periodRange("custom", "2026-12-14", "2026-12-01", "2026-12-03");
    expect(custom.fromDay).toBe("2026-12-01");
    expect(custom.to).toBe("2026-12-04T05:00:00.000Z");
  });
});

const stat = (id: string, units: number, cost: number | null): ItemStat => ({
  id, categoryId: "h", name: id.toUpperCase(), price: 100, units, sales: units * 100,
  knownUnits: cost === null ? 0 : units, cost,
  margin: cost === null ? 0 : (100 - cost) * units,
  baseMargin: cost === null ? 0 : (100 - cost) * units,
});

describe("Kasavana y Smith", () => {
  it("clasifica los cuatro cuadrantes con el corte de popularidad del 70%", () => {
    const result = menuEngineering([stat("a", 50, 40), stat("b", 40, 70), stat("c", 5, 30), stat("d", 2, 80)], "h");
    expect(result.popularityThreshold).toBe(17.5);
    expect(Object.fromEntries(result.items.map((i) => [i.id, i.quadrant]))).toEqual({ a: "star", b: "horse", c: "puzzle", d: "dog" });
  });

  it("no inventa una clasificación para platos sin costo", () => {
    const result = menuEngineering([stat("a", 10, 40), stat("nuevo", 0, null)], "h");
    expect(result.items.map((i) => i.id)).toEqual(["a"]);
    expect(result.withoutCost.map((i) => i.id)).toEqual(["nuevo"]);
  });
});
