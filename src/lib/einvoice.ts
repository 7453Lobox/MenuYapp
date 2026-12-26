/**
 * Facturación electrónica (Fase 3): pure rules shared by the server, the panel and tests.
 * MenuyApp never talks to the DIAN: an authorized provider (Factus) numbers, signs and sends each invoice
 * and returns its number, CUFE and the DIAN QR link.
 */
import type { PayMethod } from "./pos";

export type EInvoiceProvider = "factus" | "alegra" | "siigo";
export const PROVIDERS: { key: EInvoiceProvider; name: string; ready: boolean }[] = [
  { key: "factus", name: "Factus", ready: true },
  { key: "alegra", name: "Alegra", ready: false },
  { key: "siigo", name: "Siigo", ready: false },
];
export type EInvoiceEnv = "sandbox" | "production";

/** Settings kept in site_settings ("einvoice"); the provider credentials are stored apart, encrypted. */
export type EInvoiceConfig = {
  environment: EInvoiceEnv;
  provider: EInvoiceProvider;
  /** Factus numbering range of the invoices (and of the credit notes); null = the only active one. */
  rangeId: number | null;
  creditRangeId: number | null;
  /** Printed on the receipt; filled from the provider's range when the connection is tested. */
  resolution: { number: string; prefix: string; from: number; to: number; startDate: string; endDate: string };
  issuer: { name: string; nit: string; address: string; regime: string };
  /** Impuesto nacional al consumo (restaurants). included: the menu prices already contain it. */
  tax: { kind: "inc" | "none"; rate: number; included: boolean };
};
export const DEFAULT_EINVOICE: EInvoiceConfig = {
  environment: "sandbox",
  provider: "factus",
  rangeId: null,
  creditRangeId: null,
  resolution: { number: "", prefix: "", from: 0, to: 0, startDate: "", endDate: "" },
  issuer: { name: "", nit: "", address: "", regime: "Responsable del impuesto nacional al consumo" },
  tax: { kind: "inc", rate: 8, included: true },
};
export type EInvoiceSecrets = { username: string; password: string; clientId: string; clientSecret: string };

export const FACTUS_URL: Record<EInvoiceEnv, string> = { sandbox: "https://api-sandbox.factus.com.co", production: "https://api.factus.com.co" };

/* ---------------- customer ---------------- */
export const DOC_TYPES = [
  { code: "13", label: "Cédula de ciudadanía" },
  { code: "31", label: "NIT" },
  { code: "22", label: "Cédula de extranjería" },
  { code: "41", label: "Pasaporte" },
  { code: "48", label: "PPT" },
] as const;
export type DocCode = (typeof DOC_TYPES)[number]["code"];
/** Who the invoice is for. null = consumidor final. */
export type EInvoiceCustomer = { docType: DocCode; id: string; name: string; email: string; phone: string; address: string };
export const FINAL_CONSUMER = { identification_document_code: "13", identification: "22222222222", names: "Consumidor Final" };

export function customerError(c: EInvoiceCustomer | null): string | null {
  if (!c) return null;
  if (!DOC_TYPES.some((d) => d.code === c.docType)) return "Elige el tipo de documento";
  const id = c.id.replace(/[\s.-]/g, "");
  if (c.docType === "41" ? !/^[A-Za-z0-9]{4,20}$/.test(id) : !/^\d{5,15}$/.test(id)) return "El número de documento no es válido";
  if (c.name.trim().length < 3) return "Escribe el nombre o la razón social";
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) return "El correo no es válido";
  return null;
}
function factusCustomer(c: EInvoiceCustomer | null) {
  if (!c) return { ...FINAL_CONSUMER };
  const company = c.docType === "31";
  return {
    identification_document_code: c.docType,
    identification: c.id.replace(/[\s.-]/g, ""),
    legal_organization_code: company ? "1" : "2",
    ...(company ? { company: c.name.trim() } : { names: c.name.trim() }),
    tribute_code: "ZZ",
    ...(c.email.trim() ? { email: c.email.trim() } : {}),
    ...(c.phone.trim() ? { phone: c.phone.trim() } : {}),
    ...(c.address.trim() ? { address: c.address.trim() } : {}),
  };
}

/* ---------------- amounts ---------------- */
export type InvoiceLine = { code: string; name: string; qty: number; unit: number };
const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
/** Net unit price (without tax) sent to the provider: prices on the menu already include the tax. */
export function netUnit(unit: number, tax: EInvoiceConfig["tax"]): number {
  if (tax.kind === "none" || !tax.included) return Math.round(unit * 100) / 100;
  return Math.round((unit / (1 + tax.rate / 100)) * 100) / 100;
}
/** Totals as the provider computes them (net + tax per line, 2 decimals). */
export function invoiceTotals(lines: InvoiceLine[], tax: EInvoiceConfig["tax"]) {
  let net = 0, taxes = 0;
  for (const l of lines) {
    const base = Math.round(netUnit(l.unit, tax) * l.qty * 100) / 100;
    net += base;
    if (tax.kind !== "none") taxes += Math.round(base * tax.rate) / 100;
  }
  net = Math.round(net * 100) / 100; taxes = Math.round(taxes * 100) / 100;
  return { net, tax: taxes, total: Math.round((net + taxes) * 100) / 100 };
}
/** DIAN payment method codes used by Factus. */
export const PAY_CODE: Record<PayMethod, string> = { efectivo: "10", tarjeta: "48", nequi: "47", bancolombia: "47", daviplata: "47", transferencia: "47", bizum: "47", pix: "47", breb: "47", enlinea: "1", bonos: "71" };
/** The method that paid most of the receipt (the tip is not part of the invoice). */
export function mainMethod(payments: { method: PayMethod; amount: number }[]): PayMethod {
  return [...payments].sort((a, b) => b.amount - a.amount)[0]?.method ?? "efectivo";
}

/** Body of POST /v2/bills/validate (Factus V2). The tip is voluntary and stays out of the invoice. */
export function factusBill(ref: string, lines: InvoiceLine[], customer: EInvoiceCustomer | null, method: PayMethod, cfg: EInvoiceConfig, observation = "") {
  const totals = invoiceTotals(lines, cfg.tax);
  return {
    reference_code: ref,
    document: "01",
    ...(cfg.rangeId ? { numbering_range_id: cfg.rangeId } : {}),
    operation_type: "10",
    send_email: !!customer?.email.trim(),
    ...(observation ? { observation: observation.slice(0, 500) } : {}),
    payment_details: [{ payment_form: "1", payment_method_code: PAY_CODE[method], amount: money(totals.total) }],
    customer: factusCustomer(customer),
    items: lines.map((l, i) => ({
      code_reference: (l.code || `L${i + 1}`).slice(0, 40),
      name: l.name.slice(0, 150),
      quantity: l.qty.toFixed(2),
      discount_rate: "0.00",
      price: money(netUnit(l.unit, cfg.tax)),
      unit_measure_code: "94",
      standard_code: "999",
      taxes: cfg.tax.kind === "inc" ? [{ code: "04", rate: cfg.tax.rate.toFixed(2) }] : [],
    })),
  };
}
export type FactusBill = ReturnType<typeof factusBill>;
/** Credit note that cancels a whole invoice (correction concept 2: anulación). */
export function factusCreditNote(bill: FactusBill, billNumber: string, cfg: EInvoiceConfig, reason: string) {
  const { reference_code, document: _d, numbering_range_id: _n, operation_type: _o, send_email, ...rest } = bill as FactusBill & { numbering_range_id?: number };
  return {
    ...rest,
    reference_code: `${reference_code}-NC`,
    correction_concept_code: "2",
    customization_id: "20",
    bill_number: billNumber,
    ...(cfg.creditRangeId ? { numbering_range_id: cfg.creditRangeId } : {}),
    observation: `Anulación: ${reason}`.slice(0, 500),
    send_email,
  };
}

/* ---------------- status ---------------- */
export type EInvoiceStatus = "pending" | "issued" | "rejected" | "cancelled";
export type CreditStatus = "pending" | "issued" | "rejected" | null;
/** What a receipt shows about its electronic invoice. */
export type EInvoiceInfo = {
  status: EInvoiceStatus; number: string; cufe: string; qr: string; error: string; attempts: number;
  credit: CreditStatus; creditNumber: string; creditError: string;
  /** What the printed receipt needs: issuer, resolution text, tax included and whether it is the test environment. */
  print: { issuer: string; nit: string; resolution: string; taxRate: number; sandbox: boolean };
};
/** "Resolución DIAN No. X del AAAA-MM-DD · Prefijo P del 1 al 1000 · Vigente hasta AAAA-MM-DD". */
export function resolutionText(r: EInvoiceConfig["resolution"]): string {
  if (!r.number) return "";
  return [`Resolución DIAN No. ${r.number}${r.startDate ? ` del ${r.startDate}` : ""}`, `Prefijo ${r.prefix || "sin prefijo"} del ${r.from} al ${r.to}`, r.endDate ? `Vigente hasta ${r.endDate}` : ""].filter(Boolean).join(" · ");
}
/** Tax contained in a price that already includes it (rounded to pesos). */
export const includedTax = (amount: number, rate: number) => (rate > 0 ? Math.round(amount - amount / (1 + rate / 100)) : 0);
export const EINVOICE_LABEL: Record<EInvoiceStatus, string> = { pending: "Factura pendiente", issued: "Factura emitida", rejected: "Factura rechazada", cancelled: "Sin factura (anulado antes de enviar)" };
/** Next retry after n failed attempts: 1, 2, 5, 10, 20 and then every 30 minutes. */
export const retryDelayMin = (attempts: number) => [1, 2, 5, 10, 20][attempts - 1] ?? 30;

/** Warnings for the numbering resolution: few numbers left or close to expire. */
export function resolutionWarnings(r: EInvoiceConfig["resolution"], used: number | null, today = new Date()): string[] {
  const out: string[] = [];
  if (!r.number) return ["Falta la resolución de numeración: prueba la conexión para traerla del proveedor."];
  if (used != null && r.to > 0) {
    const left = r.to - used;
    if (left <= 0) out.push("Se agotó el rango de numeración autorizado.");
    else if (left <= Math.max(50, Math.round((r.to - r.from) * 0.1))) out.push(`Quedan ${left} números en el rango autorizado.`);
  }
  if (r.endDate) {
    const days = Math.floor((new Date(`${r.endDate}T23:59:59`).getTime() - today.getTime()) / 86_400_000);
    if (days < 0) out.push("La resolución de numeración está vencida.");
    else if (days <= 30) out.push(`La resolución vence en ${days} días.`);
  }
  return out;
}
