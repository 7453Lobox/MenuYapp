import { describe, expect, it } from "vitest";
import { canClose, stepOf, stepsOf } from "@/components/site/OrderSent";
import { dishDetail, keepColors, previousRange, saleParts, unitsByHour, CHART, type DashboardOrder } from "@/lib/dashboard";
import type { OrderProgress } from "@/lib/dashboard.functions";
import { nextStage, prevStage, stageOf } from "@/lib/pos";
import { panelCss, resolveLook } from "@/templates/design";

const o = (p: Partial<Parameters<typeof stageOf>[0]>) => ({ delivery: "domicilio", kitchen: "pending", dispatchedAt: null, deliveredAt: null, servedAt: null, ...p }) as Parameters<typeof stageOf>[0];
describe("los 5 estados de la cocina", () => {
  it("un domicilio pasa por los cinco", () => {
    expect([o({}), o({ kitchen: "preparing" }), o({ kitchen: "done" }), o({ kitchen: "done", dispatchedAt: "x" }), o({ kitchen: "done", dispatchedAt: "x", deliveredAt: "x" })].map(stageOf)).toEqual(["pending", "preparing", "done", "way", "delivered"]);
    expect(nextStage(o({ kitchen: "done" }))).toBe("way");
    expect(prevStage(o({ kitchen: "done", dispatchedAt: "x" }))).toBe("done");
    expect(nextStage(o({ kitchen: "done", deliveredAt: "x" }))).toBeNull();
  });
  it("una mesa no sale «En camino»", () => {
    expect(nextStage(o({ delivery: "mesa", kitchen: "done" }))).toBe("delivered");
    expect(prevStage(o({ delivery: "mesa", kitchen: "done", servedAt: "x" }))).toBe("done");
  });
  it("con domiciliario asignado sigue en cocina hasta terminarse", () => expect(stageOf(o({ kitchen: "preparing", dispatchedAt: "x" }))).toBe("preparing"));
});

describe("«Mi pedido» del cliente", () => {
  const p = (x: Partial<OrderProgress>) => ({ status: "confirmed", delivery: "domicilio", kitchen: "none", onWay: false, delivered: false, tracked: true, ...x }) as OrderProgress;
  it("no se cierra hasta la entrega", () => {
    expect([p({ status: "pending" }), p({}), p({ kitchen: "done" }), p({ kitchen: "done", onWay: true })].map(canClose)).toEqual([false, false, false, false]);
    expect(canClose(p({ delivered: true }))).toBe(true);
    expect(canClose(p({ status: "cancelled" }))).toBe(true);
    expect(canClose(null)).toBe(false);
  });
  it("muestra el mismo paso que la cocina", () => {
    expect([p({ status: "pending" }), p({ kitchen: "preparing" }), p({ kitchen: "done" }), p({ kitchen: "done", onWay: true }), p({ delivered: true })].map(stepOf)).toEqual(["got", "cook", "ready", "way", "done"]);
    expect(stepsOf("mesa")).not.toContain("way");
  });
});

const sale = (id: string, status: DashboardOrder["status"], qty: number, extra = 0): DashboardOrder => ({
  id, customerName: "Ana", customerPhone: "300", delivery: "mesa", tableNumber: "1", address: "", payment: "Nequi", cashWith: "", notes: "", status, total: qty * (20000 + extra), tip: 1000, createdAt: "2026-12-14T17:30:00.000Z", confirmedAt: null,
  items: [{ id, itemId: "pollo", categoryId: "c", name: "Pollo", unitBasePrice: 20000, unitCost: 8000, quantity: qty, unitAddonsTotal: extra, lineTotal: qty * (20000 + extra), options: [], note: "" }],
});
describe("de dónde salen los números", () => {
  const list = [sale("a", "confirmed", 2), sale("b", "confirmed", 1, 3000), sale("c", "cancelled", 1)];
  it("platos más adiciones dan el total, y la propina va aparte", () => {
    const s = saleParts(list);
    expect(s.dishes + s.extras).toBe(s.total);
    expect(s.total).toBe(list.reduce((a, x) => a + x.total, 0));
    expect(s).toMatchObject({ units: 4, extras: 3000, tips: 2000, cancelled: 1, cancelledAmount: 20000 });
  });
  it("la cuenta de un plato cuadra con sus pedidos", () => {
    const d = dishDetail(list, "pollo");
    expect(d.units).toBe(4); expect(d.base + d.extras).toBe(83000); expect(d.prices).toEqual([20000]); expect(d.where.mesa).toBe(4);
    expect(unitsByHour(list).reduce((a, n) => a + n, 0)).toBe(4);
  });
  it("cada plato conserva su color aunque cambie el orden", () => {
    const a = keepColors(new Map(), ["x", "y"]), b = keepColors(a, ["z", "y", "x"]);
    expect([b.get("x"), b.get("y"), b.get("z")]).toEqual(CHART.slice(0, 3));
    expect(keepColors(new Map(), ["1", "2", "3", "4", "5", "6", "7"]).has("7")).toBe(false);
  });
  it("hoy se compara con el mismo día de la semana pasada", () => {
    const r = previousRange("today", "2026-12-27")!;
    expect(Date.parse(r.to) - Date.parse(r.from)).toBeLessThanOrEqual(86_400_000);
    expect(r.from.slice(0, 10)).toBe("2026-12-20");
    expect(previousRange("custom", "2026-12-27")).toBeNull();
  });
});
it("el tema de la marca usa los colores del restaurante", () => {
  const css = panelCss(resolveLook("brasa", null, { primary: "#7A1FA2" } as Parameters<typeof resolveLook>[2]));
  expect(css).toMatch(/^html\[data-theme="marca"\]\{/); expect(css).toContain("--card2:"); expect(css).not.toContain("font");
});
