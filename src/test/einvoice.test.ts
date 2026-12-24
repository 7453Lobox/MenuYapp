import { describe, expect, it } from "vitest";
import {
  DEFAULT_EINVOICE, FINAL_CONSUMER, customerError, factusBill, factusCreditNote, includedTax, invoiceTotals, mainMethod, netUnit, resolutionText, resolutionWarnings, retryDelayMin,
  type EInvoiceInfo,
} from "@/lib/einvoice";
import { layout, receiptTicket, toEscPos, toHtml } from "@/lib/tickets";
import { DEFAULT_POS } from "@/lib/pos";
import type { PosOrder, PosReceipt } from "@/lib/pos.server";

const tax = DEFAULT_EINVOICE.tax; // INC 8 % included in the menu prices
const lines = [{ code: "a1", name: "Arroz Costeño · Grande", qty: 2, unit: 25900 }, { code: "b2", name: "Limonada", qty: 1, unit: 6000 }];

describe("Fase 3 · factura electrónica: montos", () => {
  it("the menu price already includes the 8 % consumption tax: net price + tax gives back the price", () => {
    expect(netUnit(25900, tax)).toBe(23981.48);
    const t = invoiceTotals(lines, tax);
    expect(t.total).toBeCloseTo(57800, 0);
    expect(Math.abs(t.total - 57800)).toBeLessThan(0.05);
    expect(t.tax).toBeCloseTo(4281.48, 1);
    expect(includedTax(57800, 8)).toBe(4281);
  });
  it("without tax the price goes as it is", () => {
    const none = { kind: "none" as const, rate: 8, included: true };
    expect(netUnit(25900, none)).toBe(25900);
    expect(invoiceTotals(lines, none)).toEqual({ net: 57800, tax: 0, total: 57800 });
  });
});

describe("Fase 3 · documento para Factus", () => {
  const bill = factusBill("HW-000123-ab12cd", lines, null, "efectivo", { ...DEFAULT_EINVOICE, rangeId: 8 }, "Pedido #HW-0012");
  it("consumidor final, INC code 04, net prices, cash payment for the invoice total (tip out)", () => {
    expect(bill.customer).toEqual(FINAL_CONSUMER);
    expect(bill.numbering_range_id).toBe(8);
    expect(bill.reference_code).toBe("HW-000123-ab12cd");
    expect(bill.items[0]).toMatchObject({ quantity: "2.00", price: "23981.48", unit_measure_code: "94", standard_code: "999", taxes: [{ code: "04", rate: "8.00" }] });
    expect(bill.payment_details).toEqual([{ payment_form: "1", payment_method_code: "10", amount: "57800.00" }]);
    expect(bill.send_email).toBe(false);
  });
  it("customer with NIT is a company; with CC a person; the email turns on sending it", () => {
    const nit = factusBill("R", lines, { docType: "31", id: "900.123.456", name: "Empresa SAS", email: "f@empresa.co", phone: "", address: "" }, "tarjeta", DEFAULT_EINVOICE);
    expect(nit.customer).toMatchObject({ identification_document_code: "31", identification: "900123456", legal_organization_code: "1", company: "Empresa SAS", email: "f@empresa.co" });
    expect(nit.send_email).toBe(true);
    expect(nit.payment_details[0]!.payment_method_code).toBe("48");
    const cc = factusBill("R", lines, { docType: "13", id: "1045678901", name: "Ana Pérez", email: "", phone: "3001234567", address: "" }, "nequi", DEFAULT_EINVOICE);
    expect(cc.customer).toMatchObject({ legal_organization_code: "2", names: "Ana Pérez", phone: "3001234567" });
    expect(cc.payment_details[0]!.payment_method_code).toBe("47");
  });
  it("credit note cancels the whole invoice (concept 2) with the same lines", () => {
    const nc = factusCreditNote(bill, "SETP990000550", { ...DEFAULT_EINVOICE, creditRangeId: 9 }, "Cliente devolvió");
    expect(nc).toMatchObject({ reference_code: "HW-000123-ab12cd-NC", correction_concept_code: "2", customization_id: "20", bill_number: "SETP990000550", numbering_range_id: 9 });
    expect(nc.items).toEqual(bill.items);
    expect("document" in nc).toBe(false);
  });
  it("validates the customer data", () => {
    expect(customerError(null)).toBeNull();
    expect(customerError({ docType: "13", id: "12", name: "Ana", email: "", phone: "", address: "" })).toMatch(/documento/);
    expect(customerError({ docType: "13", id: "1045678901", name: "A", email: "", phone: "", address: "" })).toMatch(/nombre/);
    expect(customerError({ docType: "13", id: "1045678901", name: "Ana", email: "ana@", phone: "", address: "" })).toMatch(/correo/);
    expect(customerError({ docType: "41", id: "AB12345", name: "John Doe", email: "", phone: "", address: "" })).toBeNull();
  });
  it("main payment method and retry delays", () => {
    expect(mainMethod([{ method: "efectivo", amount: 1000 }, { method: "tarjeta", amount: 9000 }])).toBe("tarjeta");
    expect([1, 2, 3, 4, 5, 6, 9].map(retryDelayMin)).toEqual([1, 2, 5, 10, 20, 30, 30]);
  });
});

describe("Fase 3 · resolución", () => {
  const r = { number: "18764000001", prefix: "SETP", from: 990000000, to: 995000000, startDate: "2026-01-01", endDate: "2027-12-31" };
  it("prints the resolution text and warns when numbers run out or it expires", () => {
    expect(resolutionText(r)).toBe("Resolución DIAN No. 18764000001 del 2026-01-01 · Prefijo SETP del 990000000 al 995000000 · Vigente hasta 2027-12-31");
    expect(resolutionWarnings(r, 990000100, new Date("2026-12-22"))).toEqual([]);
    expect(resolutionWarnings({ ...r, from: 1, to: 100 }, 95, new Date("2026-12-22"))[0]).toMatch(/Quedan 5/);
    expect(resolutionWarnings(r, null, new Date("2027-12-20"))[0]).toMatch(/vence en/);
    expect(resolutionWarnings({ ...r, number: "" }, null)[0]).toMatch(/Falta/);
  });
});

describe("Fase 3 · comprobante impreso", () => {
  const order: PosOrder = {
    id: "o1", code: "HW-0012", createdAt: "2026-12-21T17:30:00.000Z", receivedAt: "2026-12-21T17:31:00.000Z", status: "confirmed", cancelReason: "",
    customerName: "Beto", phone: "3001234567", delivery: "recoger", table: "", address: "", payment: "Efectivo", cashWith: "", notes: "",
    subtotal: 57800, tip: 0, tipPercent: null, tipBy: "none", kitchen: "none", kitchenSentAt: null, kitchenStartedAt: null, kitchenDoneAt: null,
    courierId: null, courier: "", dispatchedAt: null, deliveredAt: null, receipt: null,
    items: [{ id: "i1", name: "Arroz Costeño · Grande", qty: 2, unit: 25900, total: 51800, rice: "", side: "", note: "" }, { id: "i2", name: "Limonada", qty: 1, unit: 6000, total: 6000, rice: "", side: "", note: "" }],
    tabId: null, round: null, source: "web", waiterId: null, waiter: "", servedAt: null, comandaPrinted: false, collected: null,
  };
  const fe: EInvoiceInfo = {
    status: "issued", number: "SETP990000550", cufe: "a".repeat(96), qr: "https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=abc", error: "", attempts: 1,
    credit: null, creditNumber: "", creditError: "",
    print: { issuer: "Happy Wok SAS", nit: "901234567-1", resolution: "Resolución DIAN No. 1876 · Prefijo SETP del 1 al 1000", taxRate: 8, sandbox: true },
  };
  const receipt: PosReceipt = { id: "r1", prefix: "HW", number: 123, subtotal: 57800, tip: 0, total: 57800, createdAt: "2026-12-21T17:40:00.000Z", cashier: "Carla", voided: false,
    payments: [{ id: "p1", method: "efectivo", amount: 57800, reference: "", cashReceived: null, byCourier: false, settled: false }], einvoice: fe };
  it("issued: invoice number, tax included, resolution, CUFE, QR and the test-environment mark", () => {
    const laid = layout(receiptTicket(order, receipt, DEFAULT_POS), 48);
    const text = laid.map((l) => l.text).join("\n");
    expect(text).toContain("FACTURA ELECTRÓNICA DE VENTA");
    expect(text).toContain("No. SETP990000550");
    expect(text).toContain("NIT 901234567-1");
    expect(text).toMatch(/Incluye imp\. al consumo 8%\s+\$\s?4\.281/);
    expect(text).toContain("CUFE:");
    expect(laid.map((l) => l.text.trim()).join("")).toContain(fe.cufe);
    expect(text).toContain("SIN VALIDEZ FISCAL");
    expect(text).not.toContain("no es una factura electrónica");
    expect(laid.filter((l) => l.qr && !l.icon).map((l) => l.qr)).toEqual([fe.qr]);
    for (const w of [48, 32]) for (const l of layout(receiptTicket(order, receipt, DEFAULT_POS), w)) expect(l.text.length).toBeLessThanOrEqual(l.big ? w / 2 : w);
  });
  it("QR goes as a native ESC/POS QR and as an SVG in the browser", () => {
    const bytes = Array.from(toEscPos(receiptTicket(order, receipt, DEFAULT_POS), { width: 48, codePage: "pc850", cut: true, drawer: false }));
    const store = bytes.findIndex((b, i) => b === 0x1d && bytes[i + 1] === 0x28 && bytes[i + 2] === 0x6b && bytes[i + 5] === 0x31 && bytes[i + 6] === 0x50);
    expect(store).toBeGreaterThan(0);
    expect(String.fromCharCode(...bytes.slice(store + 8, store + 8 + fe.qr.length))).toBe(fe.qr);
    expect(toHtml([receiptTicket(order, receipt, DEFAULT_POS)], 48)).toContain('<div class="qr"><svg');
  });
  it("pending: says it is on its way; without the module: the usual note", () => {
    const pending = layout(receiptTicket(order, { ...receipt, einvoice: { ...fe, status: "pending", number: "", cufe: "" } }, DEFAULT_POS), 48).map((l) => l.text).join(" ");
    expect(pending).toContain("Factura electrónica en trámite");
    expect(pending).not.toContain("CUFE");
    const off = layout(receiptTicket(order, { ...receipt, einvoice: null }, DEFAULT_POS), 48).map((l) => l.text).join(" ");
    expect(off).toContain("Este documento no es una factura electrónica.");
  });
});
