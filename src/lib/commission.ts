/** Commission per dish ordered. Off until the Super Admin turns it on for a restaurant. Pure, so panel, server and tests share it. */
import { money } from './money';
import type { Currency } from './country';

/** percent: `rate` in hundredths of a point (250 = 2,5 %) over the value of the dishes. dish: `rate` in the currency's smallest unit for every dish. */
export type Rule = { kind: 'percent' | 'dish'; rate: number; /** Also what waiters take at the table. */ waiter: boolean; /** Also orders nobody confirmed or cancelled in 48 hours. */ late: boolean };
export type TenantRule = Rule & { on: boolean; since: string };
export const DEFAULT_RULE: Rule = { kind: 'percent', rate: 300, waiter: false, late: false };
export const MAX_PERCENT = 3000, MAX_DISH = 5_000_000, LATE_HOURS = 48;

export function normalizeRule(v: unknown, d: Rule = DEFAULT_RULE): Rule {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Rule, unknown>>, kind = o.kind === 'dish' || o.kind === 'percent' ? o.kind : d.kind, n = Math.round(Number(o.rate));
  return { kind, rate: n > 0 && n <= (kind === 'percent' ? MAX_PERCENT : MAX_DISH) ? n : d.rate, waiter: typeof o.waiter === 'boolean' ? o.waiter : d.waiter, late: typeof o.late === 'boolean' ? o.late : d.late };
}
export function normalizeTenantRule(v: unknown): TenantRule {
  const o = (v && typeof v === 'object' ? v : {}) as { on?: unknown; since?: unknown };
  return { ...normalizeRule(v), on: o.on === true, since: typeof o.since === 'string' && !Number.isNaN(Date.parse(o.since)) ? o.since : '' };
}
export const commissionOf = (r: Pick<Rule, 'kind' | 'rate'>, dishes: number, base: number) => (r.kind === 'dish' ? dishes * r.rate : Math.round((base * r.rate) / 10_000));
export const percentText = (rate: number) => `${(rate / 100).toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`;
export const ruleText = (r: Pick<Rule, 'kind' | 'rate'>, c: Currency) => (r.kind === 'percent' ? `${percentText(r.rate)} del valor de los platos` : `${money(r.rate, c)} por cada plato`);
export const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export type Sum = { orders: number; dishes: number; base: number; amount: number };
export type Cut = Sum & { id: string; period: string; status: 'pending' | 'paid' | 'waived'; at: string; paidAt: string | null };
