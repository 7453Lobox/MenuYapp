/**
 * Printable tickets for thermal printers: a small line model rendered to ESC/POS bytes or to HTML (browser fallback).
 */
import { fmt, local, parseMoney, roundCash, timeZone } from "./money";
import { CURRENCIES } from "./country";
import { choiceLines } from "./menu";
import { PAY_LABEL, changeFor, KITCHEN_LABEL, type PosSettings, type SessionSummary, PAY_METHODS } from "./pos";
import type { PosItem, PosOrder, PosReceipt } from "./pos.server";
import type { PosTab, TabReceipt } from "./mesas.server";
import { includedTax } from "./einvoice";
import { brandInfo, currentBrand } from "./brand";
import QRCode from "qrcode";

export type Line =
  | { t: "text"; text: string; align?: "left" | "center" | "right"; bold?: boolean; big?: boolean; small?: boolean }
  | { t: "row"; left: string; right: string; bold?: boolean; big?: boolean }
  | { t: "sep"; char?: string }
  | { t: "feed"; n?: number }
  /** QR code (the DIAN link of an electronic invoice, or the restaurant's Instagram with its logo in the middle). */
  | { t: "qr"; data: string; icon?: "instagram" };
/** logo: print the restaurant logo on top (customer receipts only, never on comandas). */
export type Ticket = { lines: Line[]; cut?: boolean; drawer?: boolean; logo?: boolean };
/** 1-bit raster for ESC/POS (GS v 0): bytesPerRow × height, 1 = black dot. */
export type Raster = { bytesPerRow: number; height: number; data: Uint8Array };
export type CodePage = "pc850" | "pc858" | "ascii";

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("es-CO", { timeZone: timeZone(), day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }) : "");
const hour = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString("es-CO", { timeZone: timeZone(), hour: "2-digit", minute: "2-digit", hour12: true }) : "");
const deliveryLabel = (o: PosOrder) => (o.delivery === "mesa" ? `MESA ${o.table}` : o.delivery === "domicilio" ? "DOMICILIO" : "PARA RECOGER");
export const receiptNo = (r: Pick<PosReceipt, "prefix" | "number">) => `${r.prefix ? `${r.prefix}-` : ""}${String(r.number).padStart(6, "0")}`;
const cashWithValue = (s: string) => parseMoney(s);

function header(pos: PosSettings): Line[] {
  return [
    { t: "text", text: currentBrand().name.toUpperCase(), align: "center", bold: true, big: true },
    ...pos.headerLines.filter(Boolean).map((h): Line => ({ t: "text", text: h, align: "center", small: true })),
    { t: "sep" },
  ];
}

/** Electronic invoice block of a receipt (Facturación module); otherwise the "not an invoice" note. */
function invoiceLines(r: PosReceipt): Line[] {
  const e = r.einvoice;
  if (!e || e.status === "cancelled") return [{ t: "text", text: "Este documento no es una factura electrónica.", align: "center", small: true }];
  if (e.status !== "issued") return [{ t: "text", text: "Factura electrónica en trámite: se enviará a la DIAN en cuanto haya conexión.", align: "center", small: true }];
  const tax = includedTax(r.subtotal, e.print.taxRate);
  return [
    { t: "sep", char: "-" },
    { t: "text", text: "FACTURA ELECTRÓNICA DE VENTA", align: "center", bold: true },
    { t: "text", text: `No. ${e.number}`, align: "center", bold: true },
    ...(e.print.issuer ? [{ t: "text", text: e.print.issuer, align: "center", small: true } as Line] : []),
    ...(e.print.nit ? [{ t: "text", text: `NIT ${e.print.nit}`, align: "center", small: true } as Line] : []),
    ...(tax > 0 ? [{ t: "row", left: `Incluye imp. al consumo ${e.print.taxRate}%`, right: fmt(tax) } as Line] : []),
    ...(e.print.resolution ? [{ t: "text", text: e.print.resolution, align: "center", small: true } as Line] : []),
    { t: "text", text: "CUFE:", small: true },
    { t: "text", text: e.cufe, small: true },
    { t: "qr", data: e.qr || e.cufe },
    ...(e.print.sandbox ? [{ t: "text", text: "AMBIENTE DE PRUEBAS · SIN VALIDEZ FISCAL", align: "center", bold: true } as Line] : []),
  ];
}

/** Invitation to follow the restaurant on Instagram, at the end of the receipts (Menú Digital QR). */
function instagramLines(): Line[] {
  const b = currentBrand(), url = brandInfo(b).instagram;
  if (!b.igQr || !url) return [];
  return [
    { t: "sep", char: "-" },
    { t: "text", text: b.igText, align: "center", bold: true },
    { t: "qr", data: url, icon: "instagram" },
    { t: "text", text: `@${b.instagram}`, align: "center" },
  ];
}

/** Comprobante de caja: what the customer receives. */
export function receiptTicket(o: PosOrder, r: PosReceipt, pos: PosSettings, opts: { copy?: boolean; drawer?: boolean } = {}): Ticket {
  const lines: Line[] = [...header(pos),
    { t: "text", text: pos.docLabel.toUpperCase(), align: "center", bold: true },
    { t: "text", text: `No. ${receiptNo(r)}`, align: "center", bold: true },
    ...(opts.copy ? [{ t: "text", text: "COPIA", align: "center" } as Line] : []),
    { t: "row", left: "Fecha", right: when(r.createdAt) },
    { t: "row", left: "Pedido", right: `#${o.code}` },
    { t: "row", left: "Entrega", right: deliveryLabel(o) },
    { t: "row", left: "Cliente", right: o.customerName },
    ...(r.cashier ? [{ t: "row", left: "Atendió", right: r.cashier } as Line] : []),
    { t: "sep" },
  ];
  for (const i of o.items) {
    lines.push({ t: "row", left: `${i.qty} x ${i.name}`, right: fmt(i.total) });
    for (const text of choiceLines(i.options, fmt)) lines.push({ t: "text", text: `   ${text}`, small: true });
  }
  lines.push({ t: "sep" }, { t: "row", left: "Subtotal", right: fmt(r.subtotal) });
  if (r.tip > 0) lines.push({ t: "row", left: "Propina voluntaria", right: fmt(r.tip) });
  lines.push({ t: "row", left: "TOTAL", right: fmt(r.total), bold: true, big: true }, { t: "sep", char: "-" });
  for (const p of r.payments) {
    lines.push({ t: "row", left: `${PAY_LABEL[p.method]}${p.reference ? ` (${p.reference})` : ""}${p.byCourier ? " · contra entrega" : ""}`, right: fmt(p.amount) });
    if (p.method === "efectivo" && p.cashReceived != null) {
      lines.push({ t: "row", left: "   Recibido", right: fmt(p.cashReceived) }, { t: "row", left: "   Cambio", right: fmt(changeFor(p)) });
    }
  }
  if (r.tip > 0) lines.push({ t: "text", text: "La propina es voluntaria y es para el equipo.", small: true, align: "center" });
  lines.push({ t: "sep" }, { t: "text", text: pos.footer, align: "center" }, ...invoiceLines(r), ...instagramLines(), { t: "feed", n: 2 });
  return { lines, cut: true, drawer: !!opts.drawer, logo: true };
}

/** Comanda for the kitchen: big, no prices. Deliveries show the address so the bag goes to the right place. */
export function comandaTicket(o: PosOrder, opts: { reprint?: boolean } = {}): Ticket {
  const lines: Line[] = [
    { t: "text", text: `COMANDA #${o.code}`, align: "center", bold: true, big: true },
    ...(opts.reprint ? [{ t: "text", text: "REIMPRESIÓN", align: "center", bold: true } as Line] : []),
    { t: "text", text: deliveryLabel(o), align: "center", bold: true, big: true },
    ...(o.round ? [{ t: "text", text: `RONDA ${o.round}${o.waiter ? ` · ${o.waiter}` : ""}`, align: "center", bold: true } as Line] : []),
    { t: "row", left: "Enviada", right: hour(o.kitchenSentAt ?? new Date().toISOString()) },
    { t: "sep" },
  ];
  for (const i of o.items) {
    lines.push({ t: "text", text: `${i.qty} x ${i.name}`, bold: true, big: true });
    for (const text of choiceLines(i.options)) lines.push({ t: "text", text: `  ${text}`, bold: true });
    if (i.note) lines.push({ t: "text", text: `  NOTA: ${i.note}`, bold: true });
    lines.push({ t: "feed", n: 1 });
  }
  if (o.notes) lines.push({ t: "sep", char: "-" }, { t: "text", text: `Notas: ${o.notes}`, bold: true });
  if (o.delivery === "domicilio") {
    lines.push({ t: "sep", char: "-" }, { t: "text", text: o.customerName, bold: true }, { t: "text", text: o.address }, { t: "text", text: `Tel. ${o.phone}` });
  } else lines.push({ t: "sep", char: "-" }, { t: "text", text: o.customerName, bold: true });
  lines.push({ t: "feed", n: 3 });
  return { lines, cut: true };
}

/** Dispatch ticket stapled to the bag: who receives it and what the rider collects. */
export function dispatchTicket(o: PosOrder, pos: PosSettings): Ticket {
  const r = o.receipt && !o.receipt.voided ? o.receipt : null;
  const collect = r ? r.payments.filter((p) => p.byCourier && p.method === "efectivo").reduce((s, p) => s + p.amount, 0) : o.subtotal + o.tip;
  const lines: Line[] = [
    { t: "text", text: `DESPACHO #${o.code}`, align: "center", bold: true, big: true },
    { t: "row", left: "Domiciliario", right: o.courier || "—" },
    { t: "row", left: "Salida", right: hour(o.dispatchedAt ?? new Date().toISOString()) },
    { t: "sep" },
    { t: "text", text: o.customerName, bold: true, big: true },
    { t: "text", text: o.address, bold: true },
    { t: "text", text: `Tel. ${o.phone}` },
    ...(o.notes ? [{ t: "text", text: `Notas: ${o.notes}` } as Line] : []),
    { t: "sep" },
    { t: "row", left: "Platos", right: String(o.items.reduce((s, i) => s + i.qty, 0)) },
  ];
  if (r && collect === 0) lines.push({ t: "text", text: "PAGADO", align: "center", bold: true, big: true });
  else {
    lines.push({ t: "row", left: "COBRAR", right: fmt(collect), bold: true, big: true });
    if (!r) lines.push({ t: "text", text: `Forma de pago elegida: ${o.payment}`, small: true });
    const payWith = cashWithValue(o.cashWith);
    if (payWith > collect) lines.push({ t: "row", left: `Paga con ${fmt(payWith)}`, right: `Cambio ${fmt(payWith - collect)}`, bold: true });
  }
  if (r) lines.push({ t: "row", left: pos.docLabel, right: receiptNo(r) });
  lines.push({ t: "feed", n: 3 });
  return { lines, cut: true };
}

export type CloseReport = { session: { openedAt: string; openedBy: string; openingCash: number; closedAt: string; closedBy: string }; summary: SessionSummary; counted: number; difference: number; notes?: string | undefined };
export function closeTicket(c: CloseReport, pos: PosSettings): Ticket {
  const s = c.summary;
  const lines: Line[] = [...header(pos),
    { t: "text", text: "CIERRE DE CAJA", align: "center", bold: true, big: true },
    { t: "row", left: "Apertura", right: when(c.session.openedAt) },
    { t: "row", left: "Abrió", right: c.session.openedBy },
    { t: "row", left: "Cierre", right: when(c.session.closedAt) },
    { t: "row", left: "Cerró", right: c.session.closedBy },
    { t: "sep" },
    { t: "row", left: "Comprobantes", right: String(s.receipts) },
    { t: "row", left: "Anulados", right: String(s.voided) },
    ...(s.einvoices && s.einvoices.issued + s.einvoices.pending > 0 ? [{ t: "row", left: "Facturas electrónicas", right: `${s.einvoices.issued} emitidas · ${s.einvoices.pending} pendientes` } as Line] : []),
    { t: "row", left: "Ventas", right: fmt(s.sales), bold: true },
    { t: "row", left: "Propinas", right: fmt(s.tips) },
    ...(s.tips ? [
      { t: "row", left: "  Cliente (web)", right: fmt(s.tipsClient) } as Line,
      { t: "row", left: "  Registradas en caja", right: fmt(s.tipsCashier) } as Line,
      ...s.tipList.map((x): Line => ({ t: "row", left: `  ${x.receipt} ${x.label}`, right: fmt(x.amount) })),
    ] : []),
    { t: "sep", char: "-" },
    ...PAY_METHODS.filter((m) => s.byMethod[m] > 0).map((m): Line => ({ t: "row", left: PAY_LABEL[m], right: fmt(s.byMethod[m]) })),
    { t: "sep", char: "-" },
    { t: "row", left: "Base inicial", right: fmt(c.session.openingCash) },
    { t: "row", left: "Efectivo en caja", right: fmt(s.cashSales) },
    { t: "row", left: "Liquidaciones domicilio", right: fmt(s.settlements) },
    { t: "row", left: "EFECTIVO ESPERADO", right: fmt(s.expectedCash), bold: true },
    { t: "row", left: "EFECTIVO CONTADO", right: fmt(c.counted), bold: true },
    { t: "row", left: c.difference >= 0 ? "SOBRANTE" : "FALTANTE", right: fmt(Math.abs(c.difference)), bold: true, big: true },
    ...(s.courierCashPending ? [{ t: "row", left: "Pendiente domiciliarios", right: fmt(s.courierCashPending) } as Line] : []),
    ...(c.notes ? [{ t: "text", text: `Observaciones: ${c.notes}` } as Line] : []),
    { t: "feed", n: 3 },
    { t: "text", text: "______________________________", align: "center" },
    { t: "text", text: `Firma cajera: ${c.session.closedBy}`, align: "center" },
    { t: "feed", n: 3 },
  ];
  return { lines, cut: true };
}

/** Mesero: every dish of the table, grouped as the customer sees it (rounds merged). */
function tabLines(tab: PosTab): { name: string; qty: number; total: number; options: PosItem["options"] }[] {
  const m = new Map<string, { name: string; qty: number; total: number; options: PosItem["options"] }>();
  for (const r of tab.rounds) {
    if (r.status === "cancelled") continue;
    for (const i of r.items) {
      const k = [i.name, ...i.options.map((o) => `${o.group}${o.name}`), i.unit].join("|");
      const cur = m.get(k);
      if (cur) { cur.qty += i.qty; cur.total += i.total; } else m.set(k, { name: i.name, qty: i.qty, total: i.total, options: i.options });
    }
  }
  return [...m.values()];
}

/** Precuenta: the bill brought to the table before paying. Not a receipt. */
export function precuentaTicket(tab: PosTab, pos: PosSettings, tipOptions: number[] = []): Ticket {
  const lines: Line[] = [...header(pos),
    { t: "text", text: "PRECUENTA", align: "center", bold: true, big: true },
    { t: "text", text: `MESA ${tab.table}`, align: "center", bold: true, big: true },
    { t: "row", left: "Fecha", right: when(new Date().toISOString()) },
    ...(tab.waiter ? [{ t: "row", left: "Atendió", right: tab.waiter } as Line] : []),
    { t: "sep" },
  ];
  for (const i of tabLines(tab)) {
    lines.push({ t: "row", left: `${i.qty} x ${i.name}`, right: fmt(i.total) });
    for (const text of choiceLines(i.options, fmt)) lines.push({ t: "text", text: `   ${text}`, small: true });
  }
  lines.push({ t: "sep" }, { t: "row", left: "SUBTOTAL", right: fmt(tab.subtotal), bold: true, big: true });
  if (tab.paid > 0) lines.push({ t: "row", left: "Ya pagado", right: fmt(tab.paid) }, { t: "row", left: "SALDO", right: fmt(tab.remaining), bold: true });
  if (tipOptions.length) {
    lines.push({ t: "sep", char: "-" }, { t: "text", text: "Propina voluntaria sugerida:", small: true });
    for (const p of tipOptions) lines.push({ t: "row", left: `   ${p}%`, right: fmt(roundCash((tab.remaining * p) / 100)) });
  }
  lines.push({ t: "sep" }, { t: "text", text: "Este documento no es un comprobante de pago.", align: "center", small: true }, { t: "feed", n: 3 });
  return { lines, cut: true };
}

/** Comprobante for a table: the whole bill, or one part when the bill is split. */
export function tabReceiptTicket(tab: PosTab, r: TabReceipt, pos: PosSettings, opts: { copy?: boolean; drawer?: boolean } = {}): Ticket {
  const parts = tab.receipts.filter((x) => !x.voided);
  const partNo = parts.findIndex((x) => x.id === r.id) + 1;
  const split = !(parts.length === 1 && r.subtotal === tab.subtotal);
  const lines: Line[] = [...header(pos),
    { t: "text", text: pos.docLabel.toUpperCase(), align: "center", bold: true },
    { t: "text", text: `No. ${receiptNo(r)}`, align: "center", bold: true },
    ...(opts.copy ? [{ t: "text", text: "COPIA", align: "center" } as Line] : []),
    { t: "row", left: "Fecha", right: when(r.createdAt) },
    { t: "row", left: "Mesa", right: tab.table },
    ...(split ? [{ t: "row", left: "Cuenta dividida", right: partNo > 0 ? `Parte ${partNo}` : "Parte" } as Line] : []),
    ...(r.cashier ? [{ t: "row", left: "Atendió", right: r.cashier } as Line] : []),
    { t: "sep" },
  ];
  if (r.items?.length) {
    const byId = new Map(tab.rounds.flatMap((o) => o.items).map((i) => [i.id, i]));
    for (const sel of r.items) {
      const i = byId.get(sel.id);
      if (i) lines.push({ t: "row", left: `${sel.qty} x ${i.name}`, right: fmt(i.unit * sel.qty) });
    }
  } else if (!split) {
    for (const i of tabLines(tab)) lines.push({ t: "row", left: `${i.qty} x ${i.name}`, right: fmt(i.total) });
  } else lines.push({ t: "row", left: `Parte de la cuenta (total mesa ${fmt(tab.subtotal)})`, right: fmt(r.subtotal) });
  lines.push({ t: "sep" }, { t: "row", left: "Subtotal", right: fmt(r.subtotal) });
  if (r.tip > 0) lines.push({ t: "row", left: "Propina voluntaria", right: fmt(r.tip) });
  lines.push({ t: "row", left: "TOTAL", right: fmt(r.total), bold: true, big: true }, { t: "sep", char: "-" });
  for (const p of r.payments) {
    lines.push({ t: "row", left: `${PAY_LABEL[p.method]}${p.reference ? ` (${p.reference})` : ""}`, right: fmt(p.amount) });
    if (p.method === "efectivo" && p.cashReceived != null) lines.push({ t: "row", left: "   Recibido", right: fmt(p.cashReceived) }, { t: "row", left: "   Cambio", right: fmt(changeFor(p)) });
  }
  if (split && tab.remaining > 0) lines.push({ t: "row", left: "Saldo pendiente de la mesa", right: fmt(tab.remaining) });
  if (r.tip > 0) lines.push({ t: "text", text: "La propina es voluntaria y es para el equipo.", small: true, align: "center" });
  lines.push({ t: "sep" }, { t: "text", text: pos.footer, align: "center" }, ...invoiceLines(r), ...instagramLines(), { t: "feed", n: 2 });
  return { lines, cut: true, drawer: !!opts.drawer, logo: true };
}

export function settlementTicket(courier: string, amount: number, deliveries: number, at: string, pos: PosSettings): Ticket {
  return { cut: true, lines: [...header(pos),
    { t: "text", text: "LIQUIDACIÓN DOMICILIARIO", align: "center", bold: true },
    { t: "row", left: "Domiciliario", right: courier },
    { t: "row", left: "Fecha", right: when(at) },
    { t: "row", left: "Entregas", right: String(deliveries) },
    { t: "row", left: "EFECTIVO ENTREGADO", right: fmt(amount), bold: true, big: true },
    { t: "feed", n: 2 }, { t: "text", text: "Firma: ______________________" }, { t: "feed", n: 3 },
  ] };
}

export function testTicket(label: string): Ticket {
  return { cut: true, lines: [
    { t: "text", text: currentBrand().name.toUpperCase(), align: "center", bold: true, big: true },
    { t: "text", text: "Prueba de impresión", align: "center", bold: true },
    { t: "text", text: label, align: "center" },
    { t: "sep" },
    { t: "text", text: "Acentos: á é í ó ú ñ Ñ ¿? ¡!" },
    { t: "row", left: "Ajiaco · Grande", right: fmt(CURRENCIES[local().currency].decimals ? 1250 : 48000) },
    { t: "text", text: when(new Date().toISOString()), align: "center", small: true },
    { t: "feed", n: 3 },
  ] };
}

export const kitchenStateLabel = KITCHEN_LABEL;

/* ---------------- text layout ---------------- */
function wrap(text: string, width: number): string[] {
  // A word longer than the paper (a CUFE has 96 characters) is split in pieces, never cut off.
  const words = text.split(/\s+/).filter(Boolean).flatMap((w) => (w.length > width ? w.match(new RegExp(`.{1,${width}}`, "g"))! : [w]));
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w.length > width ? w.slice(0, width) : w;
    else if ((cur + " " + w).length <= width) cur += " " + w;
    else { out.push(cur); cur = w.slice(0, width); }
  }
  if (cur) out.push(cur);
  return out.length ? out : [""];
}
function row(left: string, right: string, width: number): string[] {
  const room = width - right.length - 1;
  if (room < 6) return [...wrap(left, width), right.padStart(width)];
  const parts = wrap(left, room);
  return parts.map((p, i) => (i === parts.length - 1 ? p.padEnd(room) + " " + right : p));
}
/** Plain lines with the given character width (double-size text uses half the width). */
export type LaidLine = { text: string; align: "left" | "center" | "right"; bold: boolean; big: boolean; qr?: string; icon?: "instagram" };
export function layout(t: Ticket, width: number): LaidLine[] {
  const out: LaidLine[] = [];
  for (const l of t.lines) {
    if (l.t === "qr") out.push({ text: "", align: "center", bold: false, big: false, qr: l.data, ...(l.icon ? { icon: l.icon } : {}) });
    else if (l.t === "sep") out.push({ text: (l.char ?? "=").repeat(width), align: "left", bold: false, big: false });
    else if (l.t === "feed") for (let k = 0; k < (l.n ?? 1); k++) out.push({ text: "", align: "left", bold: false, big: false });
    else if (l.t === "row") {
      const w = l.big ? Math.floor(width / 2) : width;
      for (const s of row(l.left, l.right, w)) out.push({ text: s, align: "left", bold: !!l.bold, big: !!l.big });
    } else {
      const w = l.big ? Math.floor(width / 2) : width;
      for (const s of wrap(l.text, w)) out.push({ text: s, align: l.align ?? "left", bold: !!l.bold, big: !!l.big });
    }
  }
  return out;
}

/* ---------------- ESC/POS ---------------- */
const CP850: Record<string, number> = {
  "Ç": 0x80, "ü": 0x81, "é": 0x82, "â": 0x83, "ä": 0x84, "à": 0x85, "ç": 0x87, "ê": 0x88, "ë": 0x89, "è": 0x8a, "ï": 0x8b, "î": 0x8c, "ì": 0x8d, "Ä": 0x8e,
  "É": 0x90, "ô": 0x93, "ö": 0x94, "ò": 0x95, "û": 0x96, "ù": 0x97, "Ö": 0x99, "Ü": 0x9a, "á": 0xa0, "í": 0xa1, "ó": 0xa2, "ú": 0xa3, "ñ": 0xa4, "Ñ": 0xa5,
  "ª": 0xa6, "º": 0xa7, "¿": 0xa8, "¡": 0xad, "Á": 0xb5, "Â": 0xb6, "À": 0xb7, "Í": 0xd6, "Ó": 0xe0, "Ú": 0xe9, "°": 0xf8, "·": 0xfa,
};
function encode(text: string, cp: CodePage): number[] {
  const out: number[] = [];
  for (const ch of text.normalize("NFC")) {
    const c = ch.codePointAt(0)!;
    if (c < 128) out.push(c);
    else if (cp !== "ascii" && CP850[ch] != null) out.push(CP850[ch]!);
    else {
      const plain = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      out.push(plain.length === 1 && plain.charCodeAt(0) < 128 ? plain.charCodeAt(0) : ch === "·" ? 0x2d : 0x3f);
    }
  }
  return out;
}
const ESC = 0x1b, GS = 0x1d;
/** Native QR (GS ( k, model 2, module size 5, correction M), centered. */
function escQr(data: string): number[] {
  const d = encode(data.slice(0, 700), "ascii");
  const n = d.length + 3;
  return [ESC, 0x61, 1,
    GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0x00,
    GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, 5,
    GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31,
    GS, 0x28, 0x6b, n & 0xff, n >> 8, 0x31, 0x50, 0x30, ...d,
    GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30, 0x0a];
}
/** Image (GS v 0), centered. */
function escRaster({ bytesPerRow: x, height: y, data }: Raster): number[] {
  return [ESC, 0x61, 1, GS, 0x76, 0x30, 0, x & 0xff, x >> 8, y & 0xff, y >> 8, ...data, 0x0a];
}
/** ESC/POS bytes. Paper width in characters: 48 for 80 mm, 32 for 58 mm. */
export function toEscPos(t: Ticket, opts: { width: number; codePage: CodePage; cut: boolean; drawer: boolean; logo?: Raster | null | undefined }): Uint8Array {
  const b: number[] = [ESC, 0x40];
  if (opts.codePage !== "ascii") b.push(ESC, 0x74, opts.codePage === "pc858" ? 19 : 2);
  if (opts.drawer && t.drawer) b.push(ESC, 0x70, 0, 25, 250);
  if (t.logo && opts.logo) {
    b.push(...escRaster(opts.logo));
  }
  let align = -1, bold = -1, big = -1;
  for (const l of layout(t, opts.width)) {
    const a = l.align === "center" ? 1 : l.align === "right" ? 2 : 0;
    if (a !== align) { b.push(ESC, 0x61, a); align = a; }
    if (+l.bold !== bold) { b.push(ESC, 0x45, l.bold ? 1 : 0); bold = +l.bold; }
    if (+l.big !== big) { b.push(GS, 0x21, l.big ? 0x11 : 0); big = +l.big; }
    if (l.qr) { b.push(...(l.icon ? escRaster(qrRaster(l.qr)) : escQr(l.qr))); continue; }
    b.push(...encode(l.text, opts.codePage), 0x0a);
  }
  b.push(ESC, 0x45, 0, GS, 0x21, 0, ESC, 0x61, 0);
  if (opts.cut && t.cut) b.push(GS, 0x56, 66, 3);
  return Uint8Array.from(b);
}

/* ---------------- HTML (browser print fallback) ---------------- */
/** QR as inline SVG (synchronous, no canvas). */
export function qrSvg(data: string): string {
  const m = QRCode.create(data.slice(0, 700), { errorCorrectionLevel: "M" }).modules;
  const n = m.size;
  let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m.get(x, y)) path += `M${x + 2} ${y + 2}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
/**
 * QR with the Instagram logo in the middle. Correction H recovers up to 30 % of the code and the logo covers about 6 %.
 * `ink(x, y)` answers, in modules (with decimals), whether that point of the logo box is black.
 */
function iconQr(data: string) {
  const m = QRCode.create(data.slice(0, 300), { errorCorrectionLevel: "H" }).modules, n = m.size;
  let box = Math.round(n * 0.25);
  if ((n - box) % 2) box--;
  const at = (n - box) / 2;
  const inBox = (x: number, y: number) => x >= at && x < at + box && y >= at && y < at + box;
  return { n, box, at, dark: (x: number, y: number) => !inBox(x, y) && !!m.get(x, y) };
}
/** Instagram glyph on a 24 × 24 grid: rounded frame, lens and dot. */
export function instagramInk(x: number, y: number): boolean {
  const frame = (half: number, r: number) => { const dx = Math.max(Math.abs(x - 12) - (half - r), 0), dy = Math.max(Math.abs(y - 12) - (half - r), 0); return dx * dx + dy * dy <= r * r; };
  const d = Math.hypot(x - 12, y - 12);
  return (frame(10, 5.8) && !frame(7.8, 3.8)) || (d <= 5.1 && d >= 2.9) || Math.hypot(x - 17.2, y - 6.8) <= 1.35;
}
/** The same QR as dots for the thermal printer, which cannot draw a logo over its own QR codes. */
export function qrRaster(data: string, dots = 7): Raster {
  const q = iconQr(data), size = q.n * dots, bytesPerRow = Math.ceil(size / 8);
  const out = new Uint8Array(bytesPerRow * size), from = (q.at + 0.5) * dots, side = (q.box - 1) * dots;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const gx = ((x + 0.5 - from) / side) * 24, gy = ((y + 0.5 - from) / side) * 24;
    const logo = gx >= 0 && gx <= 24 && gy >= 0 && gy <= 24 && instagramInk(gx, gy);
    if (logo || q.dark(Math.floor(x / dots), Math.floor(y / dots))) out[y * bytesPerRow + (x >> 3)]! |= 0x80 >> (x & 7);
  }
  return { bytesPerRow, height: size, data: out };
}
export function instagramQrSvg(data: string): string {
  const q = iconQr(data);
  let path = "";
  for (let y = 0; y < q.n; y++) for (let x = 0; x < q.n; x++) if (q.dark(x, y)) path += `M${x + 2} ${y + 2}h1v1h-1z`;
  const k = (q.box - 1) / 24, o = q.at + 2.5;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${q.n + 4} ${q.n + 4}"><rect width="100%" height="100%" fill="#fff"/><path shape-rendering="crispEdges" d="${path}" fill="#000"/>`
    + `<g transform="translate(${o} ${o}) scale(${k})" fill="none" stroke="#000" stroke-width="2.2"><rect x="3.1" y="3.1" width="17.8" height="17.8" rx="4.8"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.35" fill="#000" stroke="none"/></g></svg>`;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export function toHtml(tickets: Ticket[], width: number, logoUrl?: string): string {
  const mm = width >= 48 ? 80 : 58;
  // Courier advances 0.6em per character: size the font so a full line (width chars) fits the paper and nothing is cut.
  const px = (((mm - 6) / 25.4) * 96) / (width * 0.6);
  const body = tickets.map((t) => `<div class="tk">${t.logo && logoUrl ? `<img class="lg" src="${esc(logoUrl)}" alt="">` : ""}${layout(t, width).map((l) =>
    l.qr ? `<div class="qr">${l.icon ? instagramQrSvg(l.qr) : qrSvg(l.qr)}</div>` : `<div class="l${l.bold ? " b" : ""}${l.big ? " g" : ""}" style="text-align:${l.align}">${esc(l.text) || "&nbsp;"}</div>`).join("")}</div>`).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Imprimir</title><style>
@page { size: ${mm}mm auto; margin: 0; }
body { margin: 0; font: ${px.toFixed(2)}px/1.25 "Courier New", ui-monospace, monospace; color: #000; }
.tk { width: ${mm - 6}mm; padding: 3mm; page-break-after: always; white-space: pre; overflow: hidden; }
.qr { text-align: center; margin: 2mm 0; } .qr svg { width: 30mm; height: 30mm; }
.lg { display: block; width: ${mm >= 80 ? 30 : 24}mm; margin: 0 auto 2mm; }
.b { font-weight: 700; } .g { font-size: ${(px * 2).toFixed(2)}px; line-height: 1.15; font-weight: 700; }
</style></head><body>${body}</body></html>`;
}
