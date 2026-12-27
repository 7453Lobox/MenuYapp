import { country } from "./country";
import { DINER_PAY, DINER_PAY_IDS } from "./diner-pay";
import { fmt, local, roundCash } from "./money";
import { DEFAULT_ZONES, type TableZone } from "./mesas";

/**
 * Caja, cocina y domicilios: shared types and pure rules (used by the server, the panel and tests).
 */

/** Modules the SuperAdmin turns on per restaurant (what the client contracted). */
export type Modules = {
  caja: boolean;
  /** Kitchen screen (tablet or TV) with the three states. */
  cocina: boolean;
  domicilios: boolean;
  /** Waiter app: table map, table accounts and rounds (needs Caja). */
  mesero: boolean;
  /** Electronic invoice through an authorized provider (needs Caja). */
  facturacion: boolean;
  /** Dishes in 3D and augmented reality. */
  ar: boolean;
  /** Accounts, QR codes and links the diners pay to. */
  pagos: boolean;
};
export const DEFAULT_MODULES: Modules = { caja: false, cocina: false, domicilios: false, mesero: false, facturacion: false, ar: false, pagos: false };
export const MODULE_INFO: { key: keyof Modules; name: string; desc: string; soon?: boolean }[] = [
  { key: "caja", name: "Caja", desc: "Confirmar por código, comandas impresas, cobro mixto, propina, comprobante de caja y cierre." },
  { key: "cocina", name: "Pantalla de cocina", desc: "Tablero Pendiente · En preparación · Terminado en una tablet o televisor." },
  { key: "domicilios", name: "Domicilios", desc: "Rol Domiciliario, asignación desde caja y liquidación del efectivo." },
  { key: "mesero", name: "Mesero", desc: "App del mesero en el celular: mapa de mesas, rondas a cocina, cuenta por mesa y dividir la cuenta." },
  { key: "facturacion", name: "Facturación electrónica", desc: "Factura electrónica ante la DIAN con proveedor tecnológico (Factus): CUFE y QR en el comprobante, nota crédito al anular. El restaurante contrata y paga a Factus directamente." },
  { key: "ar", name: "Platos en 3D y realidad aumentada", desc: "El cliente gira el plato en 3D y lo ve sobre su mesa con la cámara, sin instalar nada." },
  { key: "pagos", name: "Medios de pago", desc: "Tus clientes ven tus cuentas, QR y enlaces al pedir: Bre-B, Nequi, Daviplata, bancos, PSE y tarjetas con tu Wompi, Mercado Pago, Bold y más. El dinero llega directo a ti." },
];

/** Restaurant settings for caja (Administrador / Propietario). */
export type PosSettings = {
  /** The restaurant has a screen in the kitchen (needs the module). */
  kitchenScreen: boolean;
  /** With a kitchen screen, also print the comanda on paper. */
  printWithScreen: boolean;
  docLabel: "Comprobante de caja" | "Comprobante de venta";
  prefix: string;
  headerLines: string[];
  footer: string;
  /** Prints the dispatch ticket (address, amount to collect) when a rider is assigned. */
  dispatchTicket: boolean;
  /** Voluntary tip choices offered in the cart and at the till. */
  tipOptions: number[];
  /** Mesero module: dining-room zones and their table numbers. */
  tableZones: TableZone[];
};
export const DEFAULT_POS: PosSettings = {
  kitchenScreen: true,
  printWithScreen: true,
  docLabel: "Comprobante de caja",
  prefix: "",
  headerLines: [],
  footer: "¡Gracias por tu compra!",
  dispatchTicket: true,
  tipOptions: [5, 10],
  tableZones: DEFAULT_ZONES,
};

export const PAY_METHODS = ["efectivo", "tarjeta", "nequi", "bancolombia", "daviplata", "transferencia", "bizum", "pix", "breb", "enlinea", "bonos"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const PAY_LABEL: Record<PayMethod, string> = {
  efectivo: "Efectivo", tarjeta: "Tarjeta", nequi: "Nequi", bancolombia: "Bancolombia", daviplata: "Daviplata", transferencia: "Transferencia", bizum: "Bizum", pix: "Pix", breb: "Bre-B", enlinea: "Pago en línea", bonos: "Bonos de comida",
};
/** Methods offered at the till in the restaurant's country. */
export const payMethods = (): PayMethod[] => { const c = country(local().country); return PAY_METHODS.filter((m) => m === "transferencia" || m === "enlinea" || (c.code === "CO" && (m === "breb" || m === "bonos")) || c.pay.includes(PAY_LABEL[m])); };
/** Payment chosen in the cart → method preselected at the till. */
export const CART_TO_METHOD: Record<string, PayMethod> = { ...Object.fromEntries(DINER_PAY_IDS.filter((k) => DINER_PAY[k].kind === "link").map((k) => [DINER_PAY[k].name, "enlinea"])), ...Object.fromEntries(PAY_METHODS.map((m) => [PAY_LABEL[m], m])) };

/** Days an order nobody answered stays in «Pedidos nuevos». It never leaves on its own before that. */
export const INCOMING_DAYS = 60;

/** "MY-0142" from the running number. */
export const orderCode = (n: number, prefix = "MY") => `${prefix}-${String(n).padStart(4, "0")}`;
/** Reads what the cashier types, with any prefix: "142", "0142", "my142", "#MY-0142". */
export function parseCode(input: string): number | null {
  const m = input.trim().toUpperCase().replace(/\s+/g, "").match(/^#?(?:[A-Z]{1,4}-?)?0*(\d{1,7})$/);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 ? n : null;
}

/** Tip for a percent, rounded to a comfortable coin. */
export const tipFor = (subtotal: number, percent: number) => roundCash((subtotal * percent) / 100);
/** A tip is voluntary and can't exceed half the order. */
export const validTip = (subtotal: number, tip: number) => Number.isInteger(tip) && tip >= 0 && tip <= Math.floor(subtotal / 2);

export type PaymentInput = { method: PayMethod; amount: number; reference?: string | undefined; cashReceived?: number | null | undefined; byCourier?: boolean | undefined };

/** Error message for a split payment, or null when it is valid. */
export function paymentError(total: number, payments: PaymentInput[]): string | null {
  if (!payments.length) return "Agrega al menos un pago";
  if (payments.some((p) => !Number.isInteger(p.amount) || p.amount <= 0)) return "Cada pago debe ser mayor que cero";
  const sum = payments.reduce((s, p) => s + p.amount, 0);
  if (sum !== total) return sum < total ? `Faltan ${fmt(total - sum)}` : `Sobran ${fmt(sum - total)}`;
  for (const p of payments) {
    if (p.method !== "efectivo" && p.cashReceived != null) return "Solo el efectivo lleva valor recibido";
    if (p.method === "efectivo" && p.cashReceived != null && p.cashReceived < p.amount) return "El efectivo recibido es menor que el valor a pagar";
    if (p.byCourier && p.method !== "efectivo") return "Solo el efectivo lo cobra el domiciliario";
  }
  return null;
}
export const changeFor = (p: Pick<PaymentInput, "method" | "amount" | "cashReceived">) =>
  p.method === "efectivo" && p.cashReceived != null ? Math.max(0, p.cashReceived - p.amount) : 0;

export type SessionPayment = { method: PayMethod; amount: number; byCourier: boolean; voided: boolean; tip?: number };
export type SessionSummary = {
  byMethod: Record<PayMethod, number>;
  sales: number;
  tips: number;
  receipts: number;
  voided: number;
  cashSales: number;
  courierCashPending: number;
  settlements: number;
  expectedCash: number;
  /** Tips: the ones customers chose in the web cart and the ones the till added, with one line per receipt. */
  tipsClient: number;
  tipsCashier: number;
  /** Facturación module: invoices issued and still pending in this session. */
  einvoices?: { issued: number; pending: number };
  tipList: TipEntry[];
};
export type TipEntry = { receipt: string; label: string; amount: number; by: "client" | "cashier" };
type SessionReceipt = { total: number; tip: number; voided: boolean; payments: { method: PayMethod; amount: number; byCourier: boolean; settled: boolean }[];
  receipt?: string | undefined; label?: string | undefined; tipBy?: "client" | "cashier" | undefined };

/**
 * Till summary. Cash a rider collects only enters the drawer when it is settled, so expected cash is:
 * opening + cash paid at the till + settlements received.
 */
export function summarizeSession(opening: number, receipts: SessionReceipt[], settlements: number): SessionSummary {
  const byMethod = Object.fromEntries(PAY_METHODS.map((m) => [m, 0])) as Record<PayMethod, number>;
  let sales = 0, tips = 0, count = 0, voided = 0, cashSales = 0, pending = 0, tipsClient = 0;
  const tipList: TipEntry[] = [];
  for (const r of receipts) {
    if (r.voided) { voided++; continue; }
    count++;
    sales += r.total - r.tip;
    tips += r.tip;
    if (r.tip > 0) {
      const by = r.tipBy ?? "cashier";
      if (by === "client") tipsClient += r.tip;
      tipList.push({ receipt: r.receipt ?? "", label: r.label ?? "", amount: r.tip, by });
    }
    for (const p of r.payments) {
      byMethod[p.method] += p.amount;
      if (p.method === "efectivo") {
        if (p.byCourier) { if (!p.settled) pending += p.amount; }
        else cashSales += p.amount;
      }
    }
  }
  return { byMethod, sales, tips, receipts: count, voided, cashSales, courierCashPending: pending, settlements, expectedCash: opening + cashSales + settlements, tipsClient, tipsCashier: tips - tipsClient, tipList };
}

export type KitchenState = "none" | "pending" | "preparing" | "done";
export const KITCHEN_LABEL: Record<KitchenState, string> = { none: "Sin enviar", pending: "Pendiente", preparing: "En preparación", done: "Terminado" };
/** The five steps of the kitchen screen. The last two come from the delivery dates, not from the kitchen column. */
export const STAGES = ["pending", "preparing", "done", "way", "delivered"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = { pending: "Pendiente", preparing: "En preparación", done: "Terminado", way: "En camino", delivered: "Entregado" };
type Moving = { delivery: "mesa" | "domicilio" | "recoger"; kitchen: KitchenState; dispatchedAt: string | null; deliveredAt: string | null; servedAt: string | null };
/** A rider can be chosen while the food is still cooking: the order is not «En camino» until the kitchen finishes it. */
export function stageOf(o: Moving): Stage {
  if (o.deliveredAt || o.servedAt) return "delivered";
  if (o.kitchen === "pending" || o.kitchen === "preparing") return o.kitchen;
  return o.dispatchedAt && o.delivery === "domicilio" ? "way" : "done";
}
/** Only deliveries go through «En camino». */
export const nextStage = (o: Moving): Stage | null => ({ pending: "preparing", preparing: "done", done: o.delivery === "domicilio" ? "way" : "delivered", way: "delivered", delivered: null } as const)[stageOf(o)];
export const prevStage = (o: Moving): Stage | null => ({ pending: null, preparing: "pending", done: "preparing", way: "done", delivered: o.delivery === "domicilio" ? "way" : "done" } as const)[stageOf(o)];
export const nextKitchen = (s: KitchenState): KitchenState | null => (s === "pending" ? "preparing" : s === "preparing" ? "done" : null);
export const prevKitchen = (s: KitchenState): KitchenState | null => (s === "done" ? "preparing" : s === "preparing" ? "pending" : null);
