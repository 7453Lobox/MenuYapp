/**
 * Promotions on the monthly fee, managed in Super Admin → Planes y precios. Stored in site_settings "promos".
 * - free: days or months at no charge. The SuperAdmin applies it in «Gestionar»; it leaves a $0 payment.
 * - percent: discount on one payment of the monthly fee. It does not add up with the 6 and 12 month discounts: the higher one applies.
 * Each promotion is used once per restaurant (payments.promo_id). The yearly payment is never affected.
 * Pure, so the panel, the server and the tests share it.
 */
import { PERIODS, periodDiscount, type PeriodKind, type Pricing } from "./billing";
import { addDays, dayLabel, isDay } from "./service";

export type PromoPlan = "esencial" | "pro" | "multi";
export const PROMO_PLANS: PromoPlan[] = ["esencial", "pro", "multi"];
export type Promo = {
  id: string; name: string;
  kind: "free" | "percent";
  /** Only for «free». */
  unit: "day" | "month";
  /** Days, months or percentage. */
  amount: number;
  plans: PromoPlan[];
  /** First and last day it can be used (YYYY-MM-DD). */
  from: string; to: string;
  on: boolean;
  /** The restaurant sees it in Suscripción, and a discount applies to what it pays by itself. */
  visible: boolean;
};
export const MAX_PROMOS = 20;
export const promoMax = (p: Pick<Promo, "kind" | "unit">) => (p.kind === "percent" ? 90 : p.unit === "day" ? 365 : 12);

/** Why a promotion cannot be saved, or "". */
export function promoError(p: Promo): string {
  const max = promoMax(p);
  if (p.name.trim().length < 3) return "Escribe el nombre de la promoción";
  if (!Number.isInteger(p.amount) || p.amount < 1 || p.amount > max) return p.kind === "percent" ? `El descuento debe estar entre 1 y ${max} %` : `Escribe entre 1 y ${max} ${p.unit === "day" ? "días" : "meses"}`;
  if (!p.plans.length) return "Elige al menos un plan";
  if (!isDay(p.from) || !isDay(p.to)) return "Revisa las fechas de vigencia";
  if (p.to < p.from) return "La vigencia termina antes de empezar";
  return "";
}
/** Saved list without anything invalid. */
export function normalizePromos(v: unknown): Promo[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v.flatMap((x): Promo[] => {
    const o = (x && typeof x === "object" ? x : {}) as Partial<Record<keyof Promo, unknown>>;
    const s = (k: keyof Promo, max: number) => (typeof o[k] === "string" ? (o[k] as string).trim().slice(0, max) : "");
    const p: Promo = {
      id: s("id", 36), name: s("name", 60), kind: o.kind === "percent" ? "percent" : "free", unit: o.unit === "day" ? "day" : "month", amount: Number(o.amount),
      plans: PROMO_PLANS.filter((k) => Array.isArray(o.plans) && (o.plans as unknown[]).includes(k)), from: s("from", 10), to: s("to", 10), on: o.on === true, visible: o.visible === true,
    };
    if (!p.id || seen.has(p.id) || promoError(p)) return [];
    seen.add(p.id);
    return [p];
  }).slice(0, MAX_PROMOS);
}

export type PromoStatus = "off" | "used" | "soon" | "over" | "live";
export const PROMO_STATUS: Record<PromoStatus, string> = { off: "Apagada", used: "Ya usada", soon: "Programada", over: "Vencida", live: "Vigente" };
export const promoStatus = (p: Promo, day: string, used: readonly string[] = []): PromoStatus =>
  used.includes(p.id) ? "used" : !p.on ? "off" : day < p.from ? "soon" : day > p.to ? "over" : "live";
/** Promotions this plan can use today. */
export const livePromos = (list: Promo[], plan: string, day: string, used: readonly string[] = []) =>
  list.filter((p) => (p.plans as string[]).includes(plan) && promoStatus(p, day, used) === "live");

/** Months on the calendar, staying inside the month: 31 Jan + 1 = 28 Feb. */
export function plusMonths(iso: string, n: number): string {
  const [y = 0, m = 1, d = 1] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
/** Dates covered by a free period: it starts today, or when the days already paid end. */
export function freePeriod(p: Pick<Promo, "unit" | "amount">, paidUntil: string, day: string) {
  const from = paidUntil > day ? paidUntil : day;
  return { from, to: p.unit === "day" ? addDays(from, p.amount) : plusMonths(from, p.amount) };
}

/** Price of a payment. `promo` is set only when it beats the discount of the period. */
export function promoPrice(kind: PeriodKind, monthly: number, pr: Pricing, live: Promo[]) {
  const own = periodDiscount(kind, pr);
  const best = live.filter((p) => p.kind === "percent").sort((a, b) => b.amount - a.amount)[0];
  const promo = best && best.amount > own ? best : null, percent = promo ? promo.amount : own;
  const total = (off: number) => Math.round((monthly * PERIODS[kind].months * (100 - off)) / 100 / 100) * 100;
  return { promo, percent, amount: total(percent), base: total(own) };
}
export const paymentConcept = (kind: PeriodKind, label: string, percent: number, promo: Promo | null) => {
  const months = PERIODS[kind].months;
  const what = months === 1 ? `Mensualidad ${label}` : `${label} · ${months} meses`;
  return promo ? `${what} · ${promo.name} (${percent}% de descuento)` : months === 1 ? what : `${what} (${percent}% de descuento)`;
};

export const promoBenefit = (p: Pick<Promo, "kind" | "unit" | "amount">) =>
  p.kind === "percent" ? `${p.amount} % de descuento en un pago de mensualidad`
    : p.unit === "day" ? `${p.amount} ${p.amount === 1 ? "día gratis" : "días gratis"} de mensualidad` : `${p.amount} ${p.amount === 1 ? "mes gratis" : "meses gratis"} de mensualidad`;
const line = (p: Promo) => `${promoBenefit(p)}, del ${dayLabel(p.from)} al ${dayLabel(p.to)}, planes ${p.plans.join(", ")}, ${p.on ? "encendida" : "apagada"}, ${p.visible ? "visible" : "oculta"} para el cliente`;
/** What changed between two lists, for the change log. */
export function promosDiff(a: Promo[], b: Promo[]): string[] {
  const out: string[] = [];
  for (const p of b) {
    const old = a.find((x) => x.id === p.id);
    if (!old) out.push(`Promoción creada · ${p.name}: ${line(p)}`);
    else if (JSON.stringify(old) !== JSON.stringify(p)) out.push(`Promoción editada · ${old.name === p.name ? p.name : `${old.name} → ${p.name}`}: ${line(p)}`);
  }
  for (const p of a) if (!b.some((x) => x.id === p.id)) out.push(`Promoción borrada · ${p.name}`);
  return out;
}
