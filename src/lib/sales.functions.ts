import { createServerFn } from '@tanstack/react-start';
import type { Currency } from './country';

/** Pesos per unit of each currency. `null` while there is no fresh rate: then only pesos are shown. */
export type Rates = Partial<Record<Currency, number>> | null;
const HOUR = 3_600_000;
async function readRates(): Promise<Rates> {
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/COP', { signal: AbortSignal.timeout(2500) });
    const d = (await r.json()) as { result?: string; rates?: Record<string, number> };
    if (d.result !== 'success' || !d.rates) return null;
    const out: Partial<Record<Currency, number>> = {};
    for (const c of ['MXN', 'EUR', 'USD', 'BRL'] as const) { const v = Number(d.rates[c]); if (v > 0) out[c] = 1 / v; }
    return out;
  } catch { return null; }
}
/** What the sales site needs: prices in force, contact and the visitor's country. */
export const getSales = createServerFn({ method: 'GET' }).handler(async () => {
  const { memo } = await import('./memo.server');
  const { readPricing } = await import('./billing.server');
  const { readProvider } = await import('./provider.server');
  const { getRequestHeader } = await import('@tanstack/react-start/server');
  const [pricing, provider, rates] = await Promise.all([
    memo('sales:pricing', 30_000, () => readPricing()), memo('sales:provider', 30_000, () => readProvider()),
    memo('sales:rates', 12 * HOUR, async () => { const r = await readRates(); if (!r) setTimeout(() => void import('./memo.server').then((m) => m.forgetMemo('sales:rates')), 10 * 60_000).unref?.(); return r; }),
  ]);
  return { pricing, whatsapp: provider.whatsapp, legal: provider.legal, rates, ai: !!process.env['ANTHROPIC_API_KEY'], country: (getRequestHeader('cf-ipcountry') ?? '').slice(0, 2).toUpperCase() };
});
export type SalesData = Awaited<ReturnType<typeof getSales>>;
