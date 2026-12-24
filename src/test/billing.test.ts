import { describe, expect, it } from "vitest";
import { daysLeft, extendPaidUntil, modulesMonthly, monthlyAmount, monthsToCycleEnd, needsReminder, nextPlan, PACK_PRICE, periodAmount, planById, restOfYearAmount } from "@/lib/billing";

describe("billing", () => {
  it("plan prices", () => {
    expect(planById("esencial").setup).toBe(1150000);
    expect(planById("multi").setup).toBe(2150000);
    expect(planById("pro").setup).toBe(1500000);
    expect(monthlyAmount("pro")).toBe(70000);
    expect(monthlyAmount("multi", 2)).toBe(270000);
  });
  it("pro upgrades to multi-sedes", () => { expect(nextPlan("pro")?.id).toBe("multi"); });
  it("reminder starts 5 days before", () => {
    const t = new Date("2026-12-05T12:00:00Z");
    expect(daysLeft("2026-12-10", t)).toBe(5);
    expect(needsReminder("2026-12-10", t)).toBe(true);
    expect(needsReminder("2026-12-11", t)).toBe(false);
  });
  it("rest of year charges the remaining months", () => {
    expect(monthsToCycleEnd("2026-12-10", "2027-11-10")).toBe(11);
    expect(restOfYearAmount("pro", "2026-12-10", "2027-11-10")).toBe(770000);
  });
  it("modules and prepaid discounts", () => {
    expect(modulesMonthly({ caja: true, cocina: true, mesero: true, domicilios: true })).toBe(PACK_PRICE);
    expect(monthlyAmount("pro", 0, PACK_PRICE)).toBe(159900);
    expect(periodAmount("month", 159900)).toBe(159900);
    expect(periodAmount("semester", 159900)).toBe(863500);
    expect(periodAmount("year", 159900)).toBe(1631000);
  });
  it("extends from today when expired", () => {
    expect(extendPaidUntil("2026-12-10", 1, new Date("2026-12-01"))).toBe("2027-01-10");
    expect(extendPaidUntil("2026-10-01", 1, new Date("2026-11-21"))).toBe("2026-12-21");
  });
});

describe("modalidad del sitio y landing", async () => {
  const b = await import("@/lib/billing");
  it("precios de catálogo incluyen la landing en Pro y Multi", () => {
    expect(b.listPrice(b.planById("esencial"))).toBe(1150000);
    expect(b.listPrice(b.planById("pro"))).toBe(2150000);
    expect(b.listPrice(b.planById("multi"))).toBe(2650000);
    expect(b.listName(b.planById("pro"))).toBe("Pro Autogestionable Full");
  });
  it("precio anual según landing y bono", () => {
    expect(b.annualPrice("pro", "full")).toBe(2150000);
    expect(b.annualPrice("pro", "full", true)).toBe(1500000);
    expect(b.annualPrice("pro", "menu")).toBe(1500000);
    expect(b.annualPrice("multi", "full")).toBe(2650000);
    expect(b.annualPrice("multi", "menu")).toBe(2150000);
    expect(b.annualPrice("esencial", "landing")).toBe(1150000);
    expect(b.annualPrice("esencial", "menu")).toBe(1150000);
  });
  it("cada plan solo admite sus modalidades", () => {
    expect(b.normalizeMode("esencial", "full")).toBe("menu");
    expect(b.normalizeMode("esencial", "landing")).toBe("landing");
    expect(b.normalizeMode("pro", "landing")).toBe("full");
    expect(b.normalizeMode("multi", "menu")).toBe("menu");
    expect(b.normalizeMode("pro", null)).toBe("full");
  });
  it("nombre y funciones según la modalidad", () => {
    expect(b.planLabel("pro", "full")).toBe("Pro Autogestionable Full");
    expect(b.planLabel("pro", "menu")).toBe("Pro Autogestionable");
    expect(b.planFeatures("pro", "menu")).not.toContain(b.LANDING_FEATURE);
    expect(b.planFeatures("pro", "full")).toContain(b.LANDING_FEATURE);
    expect(b.planFeatures("esencial", "landing")).toContain(b.LANDING_FEATURE);
    expect(b.planFeatures("esencial", "landing").some((f) => f.startsWith("Carrito"))).toBe(false);
  });
});
