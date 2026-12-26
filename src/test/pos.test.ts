import { describe, expect, it } from "vitest";
import { changeFor, nextKitchen, orderCode, parseCode, paymentError, prevKitchen, summarizeSession, tipFor, validTip } from "@/lib/pos";
import { comandaTicket, dispatchTicket, layout, receiptTicket, toEscPos } from "@/lib/tickets";
import { DEFAULT_POS } from "@/lib/pos";
import type { PosOrder, PosReceipt } from "@/lib/pos.server";

describe("order codes", () => {
  it("formats and reads what the cashier types", () => {
    expect(orderCode(142)).toBe("MY-0142");
    expect(orderCode(12345)).toBe("MY-12345");
    for (const s of ["142", "0142", "my142", "MY-0142", "#MY-0142", " #my-142 "]) expect(parseCode(s)).toBe(142);
    expect(parseCode("abc")).toBeNull();
    expect(parseCode("0")).toBeNull();
  });
});

describe("voluntary tip", () => {
  it("rounds to $100 and is capped at half the order", () => {
    expect(tipFor(70000, 10)).toBe(7000);
    expect(tipFor(35500, 5)).toBe(1800);
    expect(validTip(70000, 35000)).toBe(true);
    expect(validTip(70000, 35100)).toBe(false);
    expect(validTip(70000, -1)).toBe(false);
  });
});

describe("split payments", () => {
  it("must add up exactly to the total", () => {
    expect(paymentError(77000, [{ method: "efectivo", amount: 50000, cashReceived: 50000 }, { method: "tarjeta", amount: 27000 }])).toBeNull();
    expect(paymentError(77000, [{ method: "efectivo", amount: 50000 }])).toBe("Faltan $27.000");
    expect(paymentError(77000, [{ method: "nequi", amount: 80000 }])).toBe("Sobran $3.000");
    expect(paymentError(77000, [])).toBe("Agrega al menos un pago");
  });
  it("checks cash received and rider collection", () => {
    expect(paymentError(10000, [{ method: "efectivo", amount: 10000, cashReceived: 5000 }])).toMatch(/menor/);
    expect(paymentError(10000, [{ method: "tarjeta", amount: 10000, byCourier: true }])).toMatch(/domiciliario/);
    expect(changeFor({ method: "efectivo", amount: 42000, cashReceived: 50000 })).toBe(8000);
  });
});

describe("till summary", () => {
  it("expected cash = opening + cash at the till + settlements; rider cash waits until settled", () => {
    const s = summarizeSession(100000, [
      { total: 77000, tip: 7000, voided: false, payments: [{ method: "efectivo", amount: 50000, byCourier: false, settled: false }, { method: "tarjeta", amount: 27000, byCourier: false, settled: false }] },
      { total: 40000, tip: 0, voided: false, payments: [{ method: "efectivo", amount: 40000, byCourier: true, settled: false }] },
      { total: 20000, tip: 0, voided: true, payments: [{ method: "efectivo", amount: 20000, byCourier: false, settled: false }] },
    ], 0);
    expect(s.sales).toBe(110000);
    expect(s.tips).toBe(7000);
    expect(s.receipts).toBe(2);
    expect(s.voided).toBe(1);
    expect(s.courierCashPending).toBe(40000);
    expect(s.expectedCash).toBe(150000);
    expect(summarizeSession(100000, [], 40000).expectedCash).toBe(140000);
  });
});

describe("kitchen states", () => {
  it("moves one step at a time", () => {
    expect(nextKitchen("pending")).toBe("preparing");
    expect(nextKitchen("preparing")).toBe("done");
    expect(nextKitchen("done")).toBeNull();
    expect(prevKitchen("done")).toBe("preparing");
  });
});

const order: PosOrder = {
  id: "o1", code: "MY-0142", createdAt: "2026-12-21T17:30:00.000Z", receivedAt: "2026-12-21T17:31:00.000Z", status: "confirmed", cancelReason: "",
  customerName: "Laura Gómez", phone: "3001234567", delivery: "domicilio", table: "", address: "Cra 38 # 52-10 apto 301", payment: "Efectivo", cashWith: "100.000", notes: "Sin cebolla",
  subtotal: 70000, tip: 7000, tipPercent: 10, tipBy: "client", kitchen: "pending", kitchenSentAt: "2026-12-21T17:32:00.000Z", kitchenStartedAt: null, kitchenDoneAt: null,
  courierId: "c1", courier: "carlos", dispatchedAt: "2026-12-21T17:50:00.000Z", deliveredAt: null, receipt: null,
  items: [{ id: "i1", name: "Ejecutivo de la Casa", qty: 1, unit: 22000, total: 22000, options: [{ g: "a", id: "c", group: "Arroz", name: "Costeño", price: 0 }, { g: "b", id: "s", group: "Acompañante", name: "Chop Suey", price: 0 }], note: "" }, { id: "i2", name: "Costeño · Grande", qty: 1, unit: 48000, total: 48000, options: [], note: "" }],
  tabId: null, round: null, source: "web", waiterId: null, waiter: "", servedAt: null, comandaPrinted: false, collected: null, online: null,
};
const receipt: PosReceipt = { id: "r1", prefix: "MY", number: 123, subtotal: 70000, tip: 7000, total: 77000, createdAt: "2026-12-21T17:40:00.000Z", cashier: "caja", voided: false,
  payments: [{ id: "p1", method: "efectivo", amount: 77000, reference: "", cashReceived: null, byCourier: true, settled: false }], einvoice: null };

describe("tickets", () => {
  it("comanda has no prices and shows the delivery address", () => {
    const text = layout(comandaTicket(order), 48).map((l) => l.text).join("\n");
    expect(text).toContain("COMANDA #MY-0142");
    expect(text).toContain("Arroz: Costeño");
    expect(text).toContain("Cra 38 # 52-10");
    expect(text).not.toContain("$");
  });
  it("comprobante shows number, tip apart and the payment", () => {
    const text = layout(receiptTicket({ ...order, receipt }, receipt, DEFAULT_POS), 48).map((l) => l.text).join("\n");
    expect(text).toContain("COMPROBANTE DE CAJA");
    expect(text).toContain("No. MY-000123");
    expect(text).toMatch(/Propina voluntaria\s+\$7\.000/);
    expect(text).toContain("no es una factura electrónica");
  });
  it("dispatch ticket tells the rider what to collect and the change", () => {
    const text = layout(dispatchTicket({ ...order, receipt }, DEFAULT_POS), 48).map((l) => l.text).join("\n");
    expect(text).toMatch(/COBRAR\s+\$77\.000/);
    expect(text).toContain("Cambio $23.000");
  });
  it("ESC/POS: init, code page 850 accents, cut", () => {
    const bytes = Array.from(toEscPos(comandaTicket(order), { width: 48, codePage: "pc850", cut: true, drawer: false }));
    expect(bytes.slice(0, 5)).toEqual([0x1b, 0x40, 0x1b, 0x74, 2]);
    expect(bytes).toContain(0xa4); // ñ in "Costeño"
    expect(bytes.slice(-4)).toEqual([0x1d, 0x56, 66, 3]);
  });
  it("lines never exceed the paper width", () => {
    for (const w of [48, 32]) for (const l of layout(receiptTicket({ ...order, receipt }, receipt, DEFAULT_POS), w)) expect(l.text.length).toBeLessThanOrEqual(l.big ? w / 2 : w);
  });
});

describe("v4.2 · cash close", () => {
  const pay = (amount: number) => [{ method: "efectivo" as const, amount, byCourier: false, settled: false }];
  it("splits tips between the web cart and the till, one line per receipt", () => {
    const s = summarizeSession(0, [
      { total: 55000, tip: 5000, voided: false, payments: pay(55000), receipt: "MY-000001", label: "#MY-0001 Ana", tipBy: "client" },
      { total: 33000, tip: 3000, voided: false, payments: pay(33000), receipt: "MY-000002", label: "Mesa 5", tipBy: "cashier" },
      { total: 20000, tip: 2000, voided: true, payments: pay(20000), receipt: "MY-000003", label: "Mesa 6", tipBy: "cashier" },
    ], 0);
    expect(s.tips).toBe(8000);
    expect(s.tipsClient).toBe(5000);
    expect(s.tipsCashier).toBe(3000);
    expect(s.tipList.map((t) => t.receipt)).toEqual(["MY-000001", "MY-000002"]);
  });
  it("close ticket shows the tip detail and ends with the cashier's signature", async () => {
    const { closeTicket } = await import("@/lib/tickets");
    const summary = summarizeSession(0, [{ total: 55000, tip: 5000, voided: false, payments: pay(55000), receipt: "MY-000001", label: "Mesa 5", tipBy: "cashier" }], 0);
    const t = closeTicket({ session: { openedAt: "2026-12-22T13:00:00.000Z", openedBy: "Ana", openingCash: 0, closedAt: "2026-12-22T23:00:00.000Z", closedBy: "Ana Pérez" }, summary, counted: 55000, difference: 0 }, DEFAULT_POS);
    const text = layout(t, 48).map((l) => l.text).join("\n");
    expect(text).toContain("MY-000001 Mesa 5");
    expect(text).toContain("Registradas en caja");
    expect(text.trim().split("\n").pop()).toContain("Firma cajera: Ana Pérez");
  });
  it("browser print sizes the font so a full line fits the paper", async () => {
    const { toHtml } = await import("@/lib/tickets");
    const px = (w: 48 | 32) => Number(/font: ([\d.]+)px/.exec(toHtml([{ lines: [] }], w))![1]);
    // 48 chars × 0.6em must fit 74 mm (≈ 279.7 px); 32 chars must fit 52 mm (≈ 196.5 px)
    expect(48 * 0.6 * px(48)).toBeLessThanOrEqual(280);
    expect(32 * 0.6 * px(32)).toBeLessThanOrEqual(197);
  });
});
