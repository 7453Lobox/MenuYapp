import { isLang, type Lang } from "../langs";
import { es, type Sales } from "./es";
export type { Sales };
/** Each visitor downloads only the language they read. */
const LOAD: Record<Lang, () => Promise<Sales>> = {
  es: async () => es, en: () => import("./en").then((m) => m.en), pt: () => import("./pt").then((m) => m.pt),
  fr: () => import("./fr").then((m) => m.fr), de: () => import("./de").then((m) => m.de), it: () => import("./it").then((m) => m.it),
};
export const loadSales = (lang: string): Promise<Sales> => LOAD[isLang(lang) ? lang : "es"]();
export const fill = (text: string, v: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, k: string) => String(v[k] ?? all));
