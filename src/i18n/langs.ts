/** The six languages of the platform. Spanish is the original. */
export const LANGS = ["es", "en", "pt", "fr", "de", "it"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAME: Record<Lang, string> = { es: "Español", en: "English", pt: "Português", fr: "Français", de: "Deutsch", it: "Italiano" };
export const LANG_LOCALE: Record<Lang, string> = { es: "es-CO", en: "en-US", pt: "pt-BR", fr: "fr-FR", de: "de-DE", it: "it-IT" };
export const isLang = (v: unknown): v is Lang => typeof v === "string" && (LANGS as readonly string[]).includes(v);
