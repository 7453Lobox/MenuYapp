import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Lang } from "@/i18n/langs";
import { localPath } from "@/i18n/path";
import type { Sales } from "@/i18n/sales";
import { COUNTRIES, CURRENCIES, type Currency } from "@/lib/country";
import type { SalesData } from "@/lib/sales.functions";
import { money } from "@/lib/money";

type Ctx = { lang: Lang; t: Sales; data: SalesData; to: (path?: string) => string; wa: (text?: string) => string; currency: Currency; setCurrency: (c: Currency) => void; /** Price in pesos, or its approximate value in the visitor's currency. */ price: (cop: number) => string; converted: boolean };
const C = createContext<Ctx | null>(null);
const BY_LANG: Record<Lang, Currency> = { es: "COP", en: "USD", pt: "BRL", fr: "EUR", de: "EUR", it: "EUR" };
const KEY = "my:app:currency";

export function SalesProvider({ lang, t, data, children }: { lang: Lang; t: Sales; data: SalesData; children: ReactNode }) {
  const [currency, set] = useState<Currency>(() => COUNTRIES.find((c) => c.code === data.country)?.currency ?? BY_LANG[lang]);
  useEffect(() => { try { const v = localStorage.getItem(KEY); if (v && v in CURRENCIES) set(v as Currency); } catch { /* private mode */ } }, []);
  const value = useMemo<Ctx>(() => {
    const rate = currency === "COP" ? 0 : (data.rates?.[currency] ?? 0);
    return {
      lang, t, data, currency, converted: !!rate, to: (p) => localPath(lang, p),
      wa: (text) => `https://api.whatsapp.com/send?phone=${data.whatsapp}&text=${encodeURIComponent(text ?? t.foot.hello)}`,
      setCurrency: (c) => { set(c); try { localStorage.setItem(KEY, c); } catch { /* private mode */ } },
      price: (cop) => (rate ? `≈ ${money(Math.round(cop / rate) * 100, currency)}${currency === "MXN" ? " MXN" : ""}` : `${money(cop, "COP")}${lang === "es" && currency === "COP" ? "" : " COP"}`),
    };
  }, [lang, t, data, currency]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
export function useSales() { const c = useContext(C); if (!c) throw new Error("SalesProvider"); return c; }
