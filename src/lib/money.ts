/**
 * Money and time of the restaurant in view. Amounts are whole numbers in the smallest unit people use:
 * pesos for COP and cents for the rest, so sums never lose decimals.
 */
import { country, CURRENCIES, type Currency } from './country';

type Local = { currency: Currency; country: string };
let client: Local = { currency: 'COP', country: 'CO' };
/** Browser only. The server takes it from the request, because it attends several restaurants at once. */
export const setLocal = (l: { currency: string; country: string }) => { client = { currency: l.currency in CURRENCIES ? (l.currency as Currency) : 'COP', country: l.country }; };
type Store = { getStore(): { tenant: { currency: string; country: string } | null } | undefined };
export const local = (): Local => {
  const t = (globalThis as { __myTenant?: Store }).__myTenant?.getStore()?.tenant;
  return t ? { currency: t.currency in CURRENCIES ? (t.currency as Currency) : 'COP', country: t.country } : client;
};
const cache = new Map<string, Intl.NumberFormat>();
export function money(n: number, currency: Currency): string {
  const c = CURRENCIES[currency], key = `${currency}${n % 100 ? 1 : 0}`;
  let f = cache.get(key);
  if (!f) cache.set(key, f = new Intl.NumberFormat(c.locale, { minimumFractionDigits: c.decimals && n % 100 ? 2 : 0, maximumFractionDigits: c.decimals, useGrouping: true }));
  const text = f.format(Math.abs(n) / 10 ** c.decimals).replace(/\u00a0/g, ' ');
  return `${n < 0 ? '-' : ''}${currency === 'EUR' ? `${text} €` : currency === 'BRL' ? `R$ ${text}` : `${c.symbol}${text}`}`;
}
/** Amount in the currency of the restaurant in view: "$32.000", "12,50 €". */
export const fmt = (n: number) => money(n, local().currency);
/** Subscription prices are always in Colombian pesos. */
export const cop = (n: number) => money(n, 'COP');
export const timeZone = () => country(local().country).tz;
export const decimals = () => CURRENCIES[local().currency].decimals;
/** What people type ("32.000", "12,50", "12.5") → whole units. */
export function parseMoney(v: string, currency: Currency = local().currency): number {
  const s = v.replace(/[^\d.,]/g, '');
  if (!CURRENCIES[currency].decimals) return Number(s.replace(/\D/g, '')) || 0;
  const m = s.match(/^(.*?)(?:[.,](\d{1,2}))?$/);
  return (Number((m?.[1] ?? '').replace(/\D/g, '')) || 0) * 100 + Number((m?.[2] ?? '').padEnd(2, '0') || 0);
}
/** Whole units → text for a field. */
export const editMoney = (n: number | null | undefined, currency: Currency = local().currency) => (n == null ? '' : CURRENCIES[currency].decimals ? (n % 100 ? (n / 100).toFixed(2) : String(n / 100)) : String(n));
/** Rounds a tip to a comfortable coin: $100 in Colombia, 10 cents in Spain. */
export const roundCash = (n: number) => { const r = CURRENCIES[local().currency].round; return Math.round(n / r) * r; };
