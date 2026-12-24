import { describe, expect, it } from "vitest";
import { DEFAULT_PRICING } from "@/lib/billing";
import { freePeriod, livePromos, normalizePromos, paymentConcept, plusMonths, promoBenefit, promoError, promoPrice, promosDiff, promoStatus, type Promo } from "@/lib/promos";

const month: Promo = { id: "primer-mes-gratis", name: "Primer mes gratis", kind: "free", unit: "month", amount: 1, plans: ["pro", "multi"], from: "2026-12-24", to: "2027-01-10", on: true, visible: true };
const off = (amount: number, id = `p${amount}`): Promo => ({ ...month, id, name: `Oferta ${amount}`, kind: "percent", amount });

describe("promociones", () => {
  it("valen desde el primer hasta el último día, en su plan y una sola vez", () => {
    expect(["2026-12-23", "2026-12-24", "2027-01-10", "2027-01-11"].map((d) => promoStatus(month, d))).toEqual(["soon", "live", "live", "over"]);
    expect(promoStatus({ ...month, on: false }, "2027-01-01")).toBe("off");
    expect(promoStatus(month, "2027-01-01", [month.id])).toBe("used");
    expect(livePromos([month], "pro", "2027-01-10")).toHaveLength(1);
    expect(livePromos([month], "esencial", "2027-01-10")).toHaveLength(0);
    expect(livePromos([month], "pro", "2027-01-10", [month.id])).toHaveLength(0);
  });
  it("el período gratis empieza hoy o al terminar lo pagado", () => {
    expect(freePeriod(month, "2026-12-01", "2026-12-26")).toEqual({ from: "2026-12-26", to: "2027-01-26" });
    expect(freePeriod(month, "2027-01-18", "2026-12-26")).toEqual({ from: "2027-01-18", to: "2027-02-18" });
    expect(freePeriod({ unit: "day", amount: 15 }, "2026-12-01", "2026-12-26")).toEqual({ from: "2026-12-26", to: "2027-01-10" });
  });
  it("respeta el fin de mes", () => {
    expect(plusMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(plusMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(plusMonths("2026-12-31", 2)).toBe("2027-02-28");
    expect(plusMonths("2026-12-10", 12)).toBe("2027-12-10");
  });
  it("cobra el mayor descuento, sin sumarlos", () => {
    expect(promoPrice("month", 70000, DEFAULT_PRICING, [])).toEqual({ promo: null, percent: 0, amount: 70000, base: 70000 });
    expect(promoPrice("month", 70000, DEFAULT_PRICING, [off(20), off(30)])).toMatchObject({ percent: 30, amount: 49000, base: 70000, promo: { id: "p30" } });
    expect(promoPrice("year", 70000, DEFAULT_PRICING, [off(10)])).toMatchObject({ promo: null, percent: 15, amount: 714000 });
    expect(promoPrice("semester", 70000, DEFAULT_PRICING, [off(10)]).promo).toBeNull();
    expect(promoPrice("month", 70000, DEFAULT_PRICING, [month]).amount).toBe(70000);
    expect(promoPrice("month", 70000, DEFAULT_PRICING, [off(90)]).amount).toBeGreaterThan(0);
  });
  it("explica el concepto y el beneficio", () => {
    expect(paymentConcept("month", "Plan Pro", 0, null)).toBe("Mensualidad Plan Pro");
    expect(paymentConcept("semester", "Plan Pro", 10, null)).toBe("Plan Pro · 6 meses (10% de descuento)");
    expect(paymentConcept("month", "Plan Pro", 20, off(20))).toBe("Mensualidad Plan Pro · Oferta 20 (20% de descuento)");
    expect(promoBenefit(month)).toBe("1 mes gratis de mensualidad");
    expect(promoBenefit({ kind: "free", unit: "day", amount: 15 })).toBe("15 días gratis de mensualidad");
  });
  it("rechaza datos no válidos y descarta lo guardado que no sirve", () => {
    expect(promoError(month)).toBe("");
    for (const bad of [{ name: "x" }, { amount: 0 }, { amount: 13 }, { amount: 1.5 }, { plans: [] }, { from: "2027-02-30" }, { to: "2026-12-01" }, { kind: "percent" as const, amount: 100 }]) expect(promoError({ ...month, ...bad })).not.toBe("");
    expect(normalizePromos(null)).toEqual([]);
    expect(normalizePromos([month, month, { id: "x" }, null, "a"])).toEqual([month]);
  });
  it("registra lo que cambió", () => {
    expect(promosDiff([], [month])[0]).toContain("Promoción creada · Primer mes gratis");
    expect(promosDiff([month], [{ ...month, on: false }])[0]).toContain("apagada");
    expect(promosDiff([month], [])).toEqual(["Promoción borrada · Primer mes gratis"]);
    expect(promosDiff([month], [month])).toEqual([]);
  });
});
