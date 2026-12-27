import { z } from "zod";
import { DINER_PAY_NAMES } from "./diner-pay";
import { fmt } from "./money";
import { choiceLines, type Picked } from "./menu";
import type { Brand } from "./brand";

export type CartLine = {
  key: string;
  itemId: string;
  name: string;
  /** Price of the dish, or of the chosen size. */
  basePrice: number;
  qty: number;
  options: Picked[];
  note?: string | undefined;
};
export const extrasTotal = (o: Picked[]) => o.reduce((s, p) => s + (p.size ? 0 : p.price), 0);
export const unitPrice = (l: Pick<CartLine, "basePrice" | "options">) => l.basePrice + extrasTotal(l.options);
export const lineTotal = (l: Pick<CartLine, "basePrice" | "options" | "qty">) => unitPrice(l) * l.qty;
export const cartTotal = (lines: CartLine[]) => lines.reduce((s, l) => s + lineTotal(l), 0);
/** Same dish, same choices and same note go in one line. */
export const lineKey = (itemId: string, options: Pick<Picked, "g" | "id">[], note?: string) =>
  [itemId, options.map((o) => `${o.g}:${o.id}`).sort().join("+"), (note ?? "").trim().toLowerCase()].join("|");
/** Name shown in the cart, WhatsApp and reports: "Hamburguesa · Doble". */
export const lineName = (l: Pick<CartLine, "name" | "options">) => { const s = l.options.find((o) => o.size); return s ? `${l.name} · ${s.name}` : l.name; };
export const lineChoices = (l: Pick<CartLine, "options">) => choiceLines(l.options, fmt).join(" · ");

const clean = (s: string) => s.replace(/[<>*_~`]/g, "").trim();

/** One dish line as the browser sends it (cart or waiter); the server re-checks it against the live menu. */
export const lineSchema = z.object({
  itemId: z.string().trim().min(1).max(100),
  name: z.string().max(80),
  basePrice: z.number().int().nonnegative(),
  qty: z.number().int().min(1).max(30),
  options: z.array(z.object({ g: z.string().max(40), id: z.string().max(40), group: z.string().max(40), name: z.string().max(60), price: z.number().int().nonnegative(), size: z.boolean().optional() })).max(60).default([]),
  note: z.string().max(120).optional().default(""),
});
export const ORDER_PAYMENTS = DINER_PAY_NAMES as [string, ...string[]];
export const checkoutSchema = z
  .object({
    name: z.string().trim().min(2, "Escribe tu nombre").max(60),
    phone: z.string().transform((v) => v.replace(/[\s().-]/g, "")).pipe(z.string().regex(/^\+?\d{7,15}$/, "Escribe un celular válido")),
    delivery: z.enum(["mesa", "domicilio", "recoger"]),
    table: z.string().trim().max(10).optional().default(""),
    address: z.string().trim().max(140).optional().default(""),
    payment: z.enum(ORDER_PAYMENTS),
    cashWith: z.string().trim().max(12).optional().default(""),
    notes: z.string().trim().max(200).optional().default(""),
    branch: z.string().uuid().or(z.literal("")).optional().default(""),
  })
  .refine((d) => d.delivery !== "domicilio" || d.address.length >= 6, { path: ["address"], message: "Escribe la dirección de entrega" })
  .refine((d) => d.delivery !== "mesa" || d.table.length >= 1, { path: ["table"], message: "Escribe el número de mesa" });
export type Checkout = z.infer<typeof checkoutSchema>;

const SEP = "———————————————";
export type OrderExtras = { code?: string; /** Link to follow the order. */ track?: string; tip?: number; tipPercent?: number | null; brand: Pick<Brand, "name" | "slogan">; branch?: string };

/** The structured order the restaurant receives by WhatsApp. It is written in Spanish by default: it is for the kitchen. */
export function buildMessage(lines: CartLine[], c: Checkout, now: Date, extras: OrderExtras) {
  const hora = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const { brand } = extras;
  const out: string[] = [`*Pedido${extras.code ? ` #${extras.code}` : ""}* · ${clean(brand.name)}`];
  if (extras.branch) out.push(`Sede: ${clean(extras.branch)}`);
  out.push(c.delivery === "domicilio" ? "🛵 Domicilio" : c.delivery === "mesa" ? `🍽️ Mesa ${clean(c.table)}` : "🛍️ Recoge en el local", SEP);
  for (const l of lines) {
    out.push(`*${l.qty} x ${lineName(l)}*  ${fmt(lineTotal(l))}`);
    for (const t of choiceLines(l.options, fmt)) out.push(`   ${t}`);
    if (l.note) out.push(`   Nota: ${clean(l.note)}`);
  }
  out.push(SEP);
  const tip = extras.tip ?? 0, total = cartTotal(lines);
  if (tip > 0) out.push(`Subtotal: ${fmt(total)}`, `Propina voluntaria${extras.tipPercent ? ` (${extras.tipPercent} %)` : ""}: ${fmt(tip)}`);
  out.push(`*TOTAL: ${fmt(total + tip)}*`, "", `👤 ${clean(c.name)} · ${c.phone}`);
  if (c.delivery === "domicilio") out.push(`📍 ${clean(c.address)}`);
  out.push(`💳 ${c.payment}${c.payment === "Efectivo" && c.cashWith ? ` (paga con ${clean(c.cashWith)})` : ""}`);
  if (c.notes) out.push(`📝 ${clean(c.notes)}`);
  out.push(`🕐 ${hora}`);
  if (extras.track) out.push("", `🔎 En qué va este pedido: ${extras.track}`);
  return out.join("\n");
}
