import { describe, expect, it } from "vitest";
import { DEFAULT_THANKS, dueAt, isPhone, normalizeThanks, noticeText, proofError, thanksText } from "@/lib/payment-notice";
import { normalizeProvider } from "@/lib/provider";

describe("comprobante de pago", () => {
  it("en el teléfono la captura es obligatoria; en el computador puede ir por WhatsApp", () => {
    expect(proofError({ whatsapp: true }, true)).not.toBe(""); expect(proofError({ whatsapp: true }, false)).toBe("");
    expect(proofError({}, false)).not.toBe(""); expect(proofError(undefined, false)).not.toBe(""); expect(proofError({ image: "x" }, true)).toBe("");
    expect(isPhone("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(true); expect(isPhone("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(false);
  });
  it("cuenta 48 horas hábiles sin sábado ni domingo, en hora de Colombia", () => {
    expect(dueAt("2026-12-21T15:00:00.000Z")).toBe("2026-12-23T15:00:00.000Z"); // lunes → miércoles
    expect(dueAt("2026-12-25T15:00:00.000Z")).toBe("2026-12-29T15:00:00.000Z"); // viernes → martes
    expect(dueAt("2026-12-26T15:00:00.000Z")).toBe("2026-12-30T05:00:00.000Z"); // sábado: empieza el lunes
  });
  it("el aviso no dice dónde está nuestro panel", () => {
    const x = noticeText({ restaurant: "Italian Pizza", concept: "Plan Pro", amount: 2749900, method: "breb", reference: "MY-1", attached: true });
    expect(x).toContain("MenuYApp"); expect(x).toContain("$2.749.900 COP"); expect(x).toContain("Bre-B"); expect(x).not.toMatch(/http|superadmin/i);
  });
  it("el agradecimiento se completa y sin producto no deja huecos", () => {
    const d = { name: "Ana", restaurant: "Italian Pizza", plan: "Plan Pro", turn: 7, product: null }, x = thanksText(DEFAULT_THANKS, d);
    expect(x.text).toContain("Hola, Ana"); expect(x.text).not.toMatch(/\{|\n{3}/); expect(x.text).toContain(DEFAULT_THANKS.tips[1]!);
    expect(thanksText({ ...DEFAULT_THANKS, offer: false }, { ...d, product: { name: "Mesero", desc: "", price: 1 } }).text).not.toContain("Mesero");
    expect(normalizeThanks({ subject: "a\nBcc: x", tips: [] })).toMatchObject({ subject: "a Bcc: x", tips: DEFAULT_THANKS.tips });
  });
  it("corrige el nombre guardado con la letra equivocada", () => { expect(normalizeProvider({ name: "MenuyApp" }).name).toBe("MenuYApp"); expect(normalizeProvider({ name: "Xatrix" }).name).toBe("Xatrix"); });
});
