import { describe, expect, it } from "vitest";
import { accountText, DEFAULT_PROVIDER, normalizeProvider, providerDiff, providerWa, providerWarnings } from "@/lib/provider";
import { DEFAULT_PRICING, normalizePricing, planById, pricingDiff } from "@/lib/billing";

describe("Cobros y contacto", () => {
  it("sin nada guardado usa los valores de fábrica y las variables PAY_*", () => {
    expect(normalizeProvider(null)).toEqual(DEFAULT_PROVIDER);
    expect(normalizeProvider(null, { nequi: " 300 111 2233 " }).accounts.nequi).toEqual({ on: true, number: "300 111 2233", holder: "" });
  });
  it("lo guardado manda sobre las variables, aunque esté vacío", () => {
    const p = normalizeProvider({ accounts: { nequi: { on: true, number: "", holder: "" } } }, { nequi: "300 111 2233" });
    expect(p.accounts.nequi.number).toBe("");
  });
  it("descarta datos inválidos y completa el indicativo", () => {
    const p = normalizeProvider({ name: "  ", whatsapp: "12", accounts: { bancolombia: { on: false, number: 5 } } });
    expect([p.name, p.whatsapp]).toEqual(["MenuyApp", "573022525442"]);
    expect(p.accounts.bancolombia).toEqual({ on: false, number: "", holder: "" });
    expect(normalizeProvider({ whatsapp: "311 222 3344" }).whatsapp).toBe("573112223344");
  });
  it("textos y enlace que ve el cliente", () => {
    expect(accountText({ on: true, number: "300 111 2233", holder: "Ana Ruiz" })).toBe("300 111 2233 · a nombre de Ana Ruiz");
    expect(accountText({ on: true, number: "", holder: "Ana Ruiz" })).toBe("");
    expect(providerWa(DEFAULT_PROVIDER, "a & b")).toBe("https://api.whatsapp.com/send?phone=573022525442&text=a%20%26%20b");
  });
  it("resumen de cambios y avisos", () => {
    const b = normalizeProvider({ name: "MenuyApp", whatsapp: "3112223344", accounts: { nequi: { on: true, number: "300", holder: "" }, bancolombia: { on: false }, daviplata: { on: false } } });
    expect(providerDiff(DEFAULT_PROVIDER, DEFAULT_PROVIDER)).toEqual([]);
    expect(providerDiff(DEFAULT_PROVIDER, b)).toEqual(["WhatsApp: 302 252 5442 → 311 222 3344", "Nequi · cuenta: vacío → 300", "Bancolombia: se oculta", "Daviplata: se oculta"]);
    expect(providerWarnings(b)).toEqual([expect.stringMatching(/Bre-B no tiene titular/), expect.stringMatching(/Nequi no tiene titular/)]);
  });
  it("Bre-B: aparece aunque lo guardado sea anterior, y otra llave nunca muestra el QR de fábrica", () => {
    expect(normalizeProvider({ accounts: { nequi: { on: true } } }).accounts.breb).toMatchObject({ on: true, number: "5425537", qr: "/pay/breb-5425537.png" });
    expect(normalizeProvider({ accounts: { breb: { on: true, number: "@otra", qr: "/pay/breb-5425537.png" } } }).accounts.breb.qr).toBe("");
    expect(normalizeProvider({ accounts: { breb: { on: true, number: "@otra", qr: "javascript:alert(1)" } } }).accounts.breb.qr).toBe("");
  });
  it("frase corta de cada plan: editable, y los precios ya guardados conservan la de fábrica", () => {
    for (const p of DEFAULT_PRICING.plans) expect(p.desc.length).toBeGreaterThan(0);
    expect(planById("pro", normalizePricing({ plans: [{ id: "pro", monthly: 80000 }] })).desc).toBe(planById("pro").desc);
    const b = normalizePricing({ plans: [{ id: "pro", desc: "Todo en tu celular" }] });
    expect(pricingDiff(DEFAULT_PRICING, b)).toEqual([expect.stringMatching(/frase corta: .* → Todo en tu celular/)]);
  });
});
