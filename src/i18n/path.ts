import { isLang, type Lang } from "./langs";
/** Language of the sales site: Spanish has no prefix; the others live under /en, /pt… */
export const langFromPath = (path: string): Lang => { const s = path.split("/")[1] ?? ""; return s !== "es" && isLang(s) ? s : "es"; };
export const localPath = (lang: Lang, path = "/") => (lang === "es" ? path : `/${lang}${path === "/" ? "" : path}`);
