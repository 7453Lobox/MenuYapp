import { describe, expect, it } from "vitest";
import { annualPrice, DEFAULT_PRICING, modulesMonthly, monthlyAmount, needsReminder, normalizePricing, packApplies, periodAmount, planById, planLabel, pricingDiff, pricingWarnings, restOfYearAmount, type Pricing } from "@/lib/billing";

const custom = (f: (p: Pricing) => void) => { const p = structuredClone(DEFAULT_PRICING); f(p); return normalizePricing(p); };

describe("Planes y precios editables", () => {
  it("sin nada guardado usa los valores de fábrica", () => {
    expect(normalizePricing(null)).toEqual(DEFAULT_PRICING);
    expect(normalizePricing({ basura: 1, plans: "x" })).toEqual(DEFAULT_PRICING);
    expect(JSON.parse(JSON.stringify(normalizePricing(JSON.parse(JSON.stringify(DEFAULT_PRICING)))))).toEqual(JSON.parse(JSON.stringify(DEFAULT_PRICING)));
  });
  it("descarta valores inválidos y conserva lo válido", () => {
    const p = normalizePricing({ plans: [{ id: "pro", monthly: -5, setup: 1800000.4, name: "" }], discounts: { semester: 500, year: "x" }, pack: { modules: ["caja", "nada"] } });
    expect(planById("pro", p).monthly).toBe(70000);
    expect(planById("pro", p).setup).toBe(1800000);
    expect(planById("pro", p).name).toBe("Pro Autogestionable");
    expect(p.discounts).toEqual({ semester: 90, year: 15 });
    expect(p.pack.modules).toEqual(["caja"]);
  });
  it("el cobro usa los precios guardados", () => {
    const p = custom((x) => { x.plans[1]!.monthly = 80000; x.plans[1]!.setup = 1600000; x.discounts.year = 20; x.extraBranch.monthly = 100000; x.reminderDays = 10; });
    expect(monthlyAmount("pro", 0, 0, p)).toBe(80000);
    expect(monthlyAmount("multi", 2, 0, p)).toBe(290000);
    expect(annualPrice("pro", "full", false, p)).toBe(2250000);
    expect(annualPrice("pro", "full", true, p)).toBe(1600000);
    expect(periodAmount("year", 100000, p)).toBe(960000);
    expect(periodAmount("semester", 100000, p)).toBe(540000);
    expect(restOfYearAmount("pro", "2026-12-10", "2027-11-10", p)).toBe(880000);
    expect(needsReminder("2026-12-15", new Date("2026-12-05T12:00:00Z"), p)).toBe(true);
    expect(needsReminder("2026-12-15", new Date("2026-12-05T12:00:00Z"))).toBe(false);
  });
  it("el paquete se cobra cuando están todos sus módulos", () => {
    const all = { caja: true, cocina: true, mesero: true, domicilios: true };
    const p = custom((x) => { x.pack.price = 90000; });
    expect(packApplies(all, p)).toBe(true);
    expect(modulesMonthly(all, p)).toBe(90000);
    expect(modulesMonthly({ ...all, facturacion: true }, p)).toBe(125000);
    expect(modulesMonthly({ caja: true, cocina: true }, p)).toBe(80000);
    expect(packApplies({ caja: true }, custom((x) => { x.pack.modules = ["caja"]; }))).toBe(false);
  });
  it("nombre del plan y precio del módulo editables", () => {
    const p = custom((x) => { x.plans[1]!.fullName = "Pro Total"; x.modules.caja.price = 40000; });
    expect(planLabel("pro", "full", p)).toBe("Pro Total");
    expect(modulesMonthly({ caja: true }, p)).toBe(40000);
  });
  it("precios v5.2: módulos solo en Pro y Multi, y el paquete ahorra", () => {
    const m = DEFAULT_PRICING.modules;
    expect([m.caja.price, m.cocina.price, m.mesero.price, m.domicilios.price, m.facturacion.price]).toEqual([43300, 36700, 32900, 27100, 35000]);
    for (const x of Object.values(m)) expect(x.plans).toEqual(["pro", "multi"]);
    const sum = DEFAULT_PRICING.pack.modules.reduce((s, k) => s + m[k].price, 0);
    expect(sum - DEFAULT_PRICING.pack.price).toBe(50100);
    for (const p of DEFAULT_PRICING.plans) expect(p.note.length).toBeLessThanOrEqual(160);
  });
  it("avisos antes de guardar", () => {
    expect(pricingWarnings(DEFAULT_PRICING)).toEqual([]);
    expect(pricingWarnings(custom((x) => { x.pack.price = 200000; }))[0]).toMatch(/cuesta más/);
    expect(pricingWarnings(custom((x) => { x.modules.mesero.plans = []; }))[0]).toMatch(/mesero/);
  });
  it("historial legible", () => {
    const b = custom((x) => { x.plans[1]!.monthly = 80000; x.discounts.year = 20; x.modules.facturacion.soon = false; });
    expect(pricingDiff(DEFAULT_PRICING, b)).toEqual([
      "Pro Autogestionable · mensualidad: $70.000 → $80.000",
      "Facturación electrónica · próximamente: sí → no",
      "Descuento 12 meses: 15 % → 20 %",
    ]);
    expect(pricingDiff(DEFAULT_PRICING, DEFAULT_PRICING)).toEqual([]);
  });
});
