import { describe, expect, it } from "vitest";
import { availableIn, DINER_PAY, DINER_PAY_NAMES, goodLink, missing, normalizeDinerPay, offeredPay, onlineRef, orderOfRef } from "@/lib/diner-pay";
import { CART_TO_METHOD, PAY_LABEL } from "@/lib/pos";
import { DEFAULT_PRICING, pricingWarnings, sellable, trialModules, TRIAL_MODULES } from "@/lib/billing";

const usual = ["Efectivo", "Nequi", "Bancolombia", "Daviplata", "Tarjeta"];
describe("Medios de pago", () => {
  it("sin el módulo, o sin nada listo, se ofrece lo de siempre", () => {
    expect(offeredPay(normalizeDinerPay(null), false, false, "CO")).toEqual(usual);
    expect(offeredPay(normalizeDinerPay({}), true, false, "CO")).toEqual(usual);
    expect(offeredPay(normalizeDinerPay(null), true, false, "CO")).toEqual(["Efectivo", "Tarjeta"]);
  });
  it("solo aparece lo encendido y completo", () => {
    const c = normalizeDinerPay({ breb: { on: true, number: "@brasa", holder: "Ana Ruiz" }, nequi: { on: true, number: "300" }, enlinea: { on: true }, bold: { on: true, url: "http://bold.co/x" }, addi: { on: true, url: "https://addi.com/x" } });
    expect(offeredPay(c, true, false, "CO")).toEqual(["Bre-B", "Addi"]);
    expect(offeredPay(c, true, true, "CO")).toEqual(["Bre-B", "Pago en línea", "Addi"]);
    expect(missing("nequi", c.nequi, false)).toBe("Falta: titular");
  });
  it("cada país ve los suyos", () => {
    expect(availableIn("CO")).toContain("daviplata"); expect(availableIn("CO")).not.toContain("bizum");
    expect(availableIn("MX")).not.toContain("breb"); expect(availableIn("ES")).toContain("bizum");
  });
  it("descarta enlaces, imágenes y textos peligrosos", () => {
    for (const u of ["javascript:alert(1)", "http://bold.co", "https://a:b@bold.co", "https://localhost", "x"]) expect(goodLink(u)).toBe(false);
    const c = normalizeDinerPay({ breb: { on: true, number: "<b>1</b>", holder: "x", qr: "data:image/svg+xml;base64,AAAA" } });
    expect([c.breb.number, c.breb.qr]).toEqual(["b1/b", ""]);
  });
  it("todos caben en el pedido y tienen su forma de cobro en la caja", () => {
    for (const n of DINER_PAY_NAMES) { expect(n.length).toBeLessThanOrEqual(20); expect(PAY_LABEL[CART_TO_METHOD[n]!], n).toBeTruthy(); }
    expect(CART_TO_METHOD[DINER_PAY.bold.name]).toBe("enlinea");
  });
  it("la referencia dice qué pedido paga", () => {
    const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
    expect(orderOfRef(onlineRef(id))).toBe(id); expect(orderOfRef(`X-${id}`)).toBeNull();
  });
  it("no se vende hasta que tenga precio", () => {
    expect(sellable({ plan: "pro", mode: "full", modules: { ...TRIAL_MODULES, pagos: true }, extraBranches: 0 }).pagos).toBe(false);
    expect(trialModules(DEFAULT_PRICING).pagos).toBe(false);
    const on = { ...DEFAULT_PRICING, modules: { ...DEFAULT_PRICING.modules, pagos: { ...DEFAULT_PRICING.modules.pagos, soon: false } } };
    expect(trialModules(on).pagos).toBe(true); expect(pricingWarnings(on).join()).toContain("Medios de pago está a la venta con precio $0");
  });
});
