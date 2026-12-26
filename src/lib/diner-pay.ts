/**
 * «Medios de pago» module: how the diners of a restaurant pay it. The money goes straight to the restaurant.
 * Pure, so the panel, the public cart, the server and the tests share it.
 */
import { country } from "./country";

export type PayKind = "local" | "account" | "link" | "wompi";
export type FieldKey = "bank" | "type" | "number" | "holder" | "doc" | "url" | "note";
/** `name` is what the order keeps (20 characters at most); `method` is how the till records it. */
type Def = { name: string; kind: PayKind; help: string; fields: FieldKey[]; need: FieldKey[]; label?: Partial<Record<FieldKey, string>>; hint?: Partial<Record<FieldKey, string>>; qr?: boolean; in?: string[] };
const wallet = (name: string, help: string): Def => ({ name, kind: "account", help, fields: ["number", "holder"], need: ["number", "holder"], label: { number: "Celular" }, hint: { number: "300 123 4567" }, qr: true, in: ["CO"] });
const link = (name: string, help: string, only?: string[]): Def => ({ name, kind: "link", help, fields: ["url"], need: ["url"], label: { url: "Enlace de pago" }, hint: { url: "https://…" }, ...(only ? { in: only } : {}) });
export const DINER_PAY = {
  efectivo: { name: "Efectivo", kind: "local", help: "En la mesa, al recoger o al recibir.", fields: ["note"], need: [] },
  tarjeta: { name: "Tarjeta", kind: "local", help: "Con tu datáfono, en el local o al entregar.", fields: ["note"], need: [], hint: { note: "Llevamos datáfono a tu casa" } },
  breb: { name: "Bre-B", kind: "account", help: "Tu llave recibe pagos desde cualquier banco o billetera.", fields: ["number", "holder"], need: ["number", "holder"], label: { number: "Llave" }, hint: { number: "Celular, cédula, correo o @alias" }, qr: true, in: ["CO"] },
  nequi: wallet("Nequi", "Tu número de Nequi y, si quieres, su QR."),
  daviplata: wallet("Daviplata", "Tu número de Daviplata y, si quieres, su QR."),
  bancolombia: { name: "Bancolombia", kind: "account", help: "Transferencia a tu cuenta o pago con tu QR.", fields: ["type", "number", "holder", "doc"], need: ["number", "holder"], hint: { number: "000-000000-00" }, qr: true, in: ["CO"] },
  transferencia: { name: "Transferencia", kind: "account", help: "Cuenta de cualquier otro banco.", fields: ["bank", "type", "number", "holder", "doc"], need: ["bank", "number", "holder"] },
  enlinea: { name: "Pago en línea", kind: "wompi", help: "Tarjetas, PSE, Nequi y botón Bancolombia con tu cuenta de Wompi. El pago se confirma solo.", fields: [], need: [], in: ["CO"] },
  mercadopago: link("Mercado Pago", "Tu enlace de cobro de Mercado Pago.", ["CO", "MX", "BR"]),
  bold: link("Bold", "Tu enlace de pago de Bold.", ["CO"]),
  epayco: link("ePayco", "Tu enlace de cobro de ePayco.", ["CO"]),
  payu: link("PayU", "Tu enlace de pago de PayU.", ["CO"]),
  addi: link("Addi", "Tu enlace para pagar a cuotas con Addi.", ["CO"]),
  paypal: link("PayPal", "Para clientes del exterior."),
  bonos: { name: "Bonos de comida", kind: "local", help: "Bonos o tarjetas de alimentación que recibes en el local.", fields: ["note"], need: [], hint: { note: "Cuáles recibes" }, in: ["CO"] },
  bizum: { name: "Bizum", kind: "account", help: "Tu número de Bizum.", fields: ["number", "holder"], need: ["number", "holder"], label: { number: "Celular" }, in: ["ES"] },
  pix: { name: "Pix", kind: "account", help: "Tu llave Pix y, si quieres, su QR.", fields: ["number", "holder"], need: ["number", "holder"], label: { number: "Llave" }, qr: true, in: ["BR"] },
} as const satisfies Record<string, Def>;
export type DinerPayId = keyof typeof DINER_PAY;
export const DINER_PAY_IDS = Object.keys(DINER_PAY) as DinerPayId[];
export const payDef = (id: DinerPayId): Def => DINER_PAY[id];
export const FIELD_LABEL: Record<FieldKey, string> = { bank: "Banco", type: "Tipo de cuenta", number: "Número de cuenta", holder: "Titular", doc: "Cédula o NIT (opcional)", url: "Enlace", note: "Nota para el cliente (opcional)" };
export const ACCOUNT_TYPES = ["Ahorros", "Corriente"] as const;
export const DINER_PAY_NAMES = DINER_PAY_IDS.map((k) => DINER_PAY[k].name);
export const payIdOf = (name: string) => DINER_PAY_IDS.find((k) => DINER_PAY[k].name === name);
export const availableIn = (code: string) => DINER_PAY_IDS.filter((k) => { const d = payDef(k); return !d.in || d.in.includes(code); });

export type PayData = { on: boolean; qr: string } & Record<FieldKey, string>;
export type DinerPayConfig = Record<DinerPayId, PayData>;
export const QR_LIMIT = 400_000;
const QR = /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/;
const LIMIT: Record<FieldKey, number> = { bank: 40, type: 20, number: 80, holder: 80, doc: 30, url: 400, note: 120 };
/** Only https, with a real domain and without a user inside the address. */
export const goodLink = (v: string) => { try { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes("."); } catch { return false; } };

export function normalizeDinerPay(v: unknown): DinerPayConfig {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<DinerPayId, Partial<PayData>>>;
  return Object.fromEntries(DINER_PAY_IDS.map((k) => {
    const d = payDef(k), x = o[k] ?? {}, text = (f: FieldKey) => (d.fields.includes(f) && typeof x[f] === "string" ? x[f]!.replace(/[<>]/g, "").trim().slice(0, LIMIT[f]) : "");
    const on = typeof x.on === "boolean" ? x.on : !v && (k === "efectivo" || k === "tarjeta");
    return [k, { on, bank: text("bank"), type: text("type"), number: text("number"), holder: text("holder"), doc: text("doc"), url: text("url"), note: text("note"),
      qr: d.qr && typeof x.qr === "string" && x.qr.length <= QR_LIMIT && QR.test(x.qr) ? x.qr : "" } satisfies PayData];
  })) as DinerPayConfig;
}
/** What is missing before the diners can see a method, or "" when it is ready. */
export function missing(k: DinerPayId, x: PayData, keys: boolean): string {
  const d = payDef(k);
  if (d.kind === "wompi") return keys ? "" : "Guarda las claves de tu cuenta de Wompi";
  const f = d.need.find((n) => !x[n]);
  if (f) return `Falta: ${(d.label?.[f] ?? FIELD_LABEL[f]).toLowerCase()}`;
  return d.kind === "link" && !goodLink(x.url) ? "El enlace debe empezar por https://" : "";
}
/** Names offered in the cart. Without the module, or with nothing ready, the usual ones of the country. */
export function offeredPay(cfg: DinerPayConfig, module: boolean, keys: boolean, code: string): string[] {
  const usual = country(code).pay;
  if (!module) return usual;
  const list = availableIn(code).filter((k) => cfg[k].on && !missing(k, cfg[k], keys)).map((k) => DINER_PAY[k].name as string);
  return list.length ? list : usual;
}
export const kindOf = (name: string): PayKind | null => { const k = payIdOf(name); return k ? DINER_PAY[k].kind : null; };

/** What changed, without writing whole account numbers in the log. */
export function dinerPayLog(cfg: DinerPayConfig) {
  const end = (s: string) => (s ? `…${s.slice(-4)}` : "sin datos");
  return Object.fromEntries(DINER_PAY_IDS.map((k) => { const x = cfg[k], d = payDef(k);
    return [k, `${x.on ? "Activo" : "Apagado"}${d.kind === "account" ? ` · ${end(x.number)} · ${x.holder || "sin titular"}${x.qr ? ` · con QR (${x.qr.length})` : ""}` : d.kind === "link" ? ` · ${x.url || "sin enlace"}` : ""}`]; }));
}
export const dinerPayNames = Object.fromEntries(DINER_PAY_IDS.map((k) => [k, DINER_PAY[k].name])) as Record<string, string>;

/* Wompi with the restaurant's own account */
export const wompiKeys = { pub: /^pub_(test|prod)_\w{10,100}$/, integrity: /^(test|prod)_integrity_\w{10,100}$/, events: /^(test|prod)_events_\w{10,100}$/ };
/** Reference of one payment attempt; it says which order it pays. */
export const onlineRef = (orderId: string, now = Date.now()) => `PED-${orderId}-${now.toString(36)}`;
export const orderOfRef = (ref: string) => /^PED-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})-[0-9a-z]+$/.exec(ref)?.[1] ?? null;
