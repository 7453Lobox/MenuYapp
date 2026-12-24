/** Texts, photos and sections of a restaurant's page. Each template brings its own; the restaurant changes what it wants. */
import { brandInfo, type Brand } from "./brand";
import { template } from "@/templates/registry";

const COMMON = {
  heroLead: "Mira la carta, elige y pide en un minuto.",
  marquee: "Recién hecho, Ingredientes frescos, Pide desde tu mesa, Sin descargar nada",
  stepsEyebrow: "Así lo hacemos", stepsTitle: "De la cocina\na tu mesa",
  step1Title: "Elegimos bien", step1Text: "Ingredientes frescos todos los días.",
  step2Title: "Cocinamos al momento", step2Text: "Cada plato sale cuando lo pides.",
  step3Title: "Lo disfrutas", step3Text: "En tu mesa, para llevar o a domicilio.",
  expandEyebrow: "La especialidad", expandTitle: "Hecho para\n*repetir*", expandText: "El plato por el que nos conocen.", expandButton: "Ver la carta",
  featEyebrow: "Platos estrella", featTitle: "Los que más salen",
  comboEyebrow: "Para no pensar", comboTitle: "Combos",
  visitEyebrow: "Visítanos", visitTitle: "Te esperamos",
  seoTitle: "{titulo}", seoText: "{especialidad} en {ciudad}. Mira la carta con fotos y precios y pide por WhatsApp. {direccion}.",
  seoMenuTitle: "Carta · {titulo}", seoMenuText: "Carta de {nombre} con fotos, precios y opciones. Pide desde tu mesa, para llevar o a domicilio.",
} as const;
export type TextKey = keyof typeof COMMON;
export const TEXT_KEYS = Object.keys(COMMON) as TextKey[];
export const TEXT_MAX = 400;
export const PHOTO_SLOTS = ["hero", "hero2", "step1", "step2", "step3", "expand", "facade"] as const;
export type PhotoSlot = (typeof PHOTO_SLOTS)[number];
/** Blocks of the home page, in the order they are shown. The cover and the footer are always there. */
export const SECTIONS = ["marquee", "steps", "expand", "featured", "combos", "ar", "visit"] as const;
export type SectionId = (typeof SECTIONS)[number];
export const SECTION_INFO: Record<SectionId, { name: string; help: string }> = {
  marquee: { name: "Cinta animada", help: "Frases cortas que se mueven debajo de la portada." },
  steps: { name: "3 pasos", help: "Cuenta en tres momentos cómo trabajan." },
  expand: { name: "Foto que crece", help: "Una foto que ocupa toda la pantalla al bajar." },
  featured: { name: "Platos estrella", help: "Carrusel con los platos que quieres vender más." },
  combos: { name: "Combos", help: "Una categoría destacada con sus opciones a la vista." },
  ar: { name: "Platos en 3D", help: "Se muestra cuando hay platos con modelo 3D." },
  visit: { name: "Visítanos", help: "Dirección, horario, mapa y redes." },
};
export type SiteContent = {
  texts: Record<TextKey, string>;
  photos: Record<PhotoSlot, string>;
  sections: { id: SectionId; on: boolean }[];
  /** Dishes of the carousel, in order. Empty = the first ones with a photo. */
  featured: string[];
  /** Category shown in «Combos». */
  combos: string;
  /** Letters before the order number: MY-0142. */
  prefix: string;
  /** Prefixes used before, so orders already created are still found by their code. */
  oldPrefixes: string[];
};
export const DEFAULT_PREFIX = "MY";
/** orders.code holds 12 characters: up to 4 letters, the dash and 7 digits. */
export const PREFIX = /^[A-Z]{1,4}$/;
export const PHOTO_URL = /^\/(api\/media|t)\/[\w./-]{3,120}$/;

/** Saved content over the template's; anything missing or invalid falls back to the template. */
export function normalizeContent(v: unknown, tpl?: string): SiteContent {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, T = template(tpl);
  const obj = (k: string) => (o[k] && typeof o[k] === "object" ? o[k] : {}) as Record<string, unknown>;
  const t = obj("texts"), ph = obj("photos"), str = (x: unknown): x is string => typeof x === "string";
  const prefix = str(o["prefix"]) && PREFIX.test(o["prefix"]) ? o["prefix"] : DEFAULT_PREFIX;
  const saved = (Array.isArray(o["sections"]) ? o["sections"] : []).filter((s): s is { id: SectionId; on: boolean } => !!s && SECTIONS.includes(s.id)).map((s) => ({ id: s.id, on: !!s.on }));
  const seen = new Set(saved.map((s) => s.id));
  const strings = (x: unknown, max: number) => (Array.isArray(x) ? x.filter(str).slice(0, max) : []);
  return {
    texts: Object.fromEntries(TEXT_KEYS.map((k) => { const x = t[k]; return [k, str(x) && x.trim() ? x.trim().slice(0, TEXT_MAX) : T.texts[k] ?? COMMON[k]]; })) as Record<TextKey, string>,
    photos: Object.fromEntries(PHOTO_SLOTS.map((s) => { const x = ph[s]; return [s, str(x) && PHOTO_URL.test(x) ? x : T.photos[s]]; })) as Record<PhotoSlot, string>,
    sections: [...saved.filter((s, i) => saved.findIndex((x) => x.id === s.id) === i), ...SECTIONS.filter((s) => !seen.has(s)).map((id) => ({ id, on: true }))],
    featured: strings(o["featured"], 12), combos: str(o["combos"]) ? o["combos"].slice(0, 80) : "",
    prefix, oldPrefixes: [...new Set(strings(o["oldPrefixes"], 20).filter((x) => PREFIX.test(x) && x !== prefix))],
  };
}
export const DEFAULT_CONTENT: SiteContent = normalizeContent(null);

/** Replaces {nombre}, {ciudad}… with the brand data. */
export function fillText(text: string, b: Brand): string {
  const info = brandInfo(b);
  const values: Record<string, string> = { nombre: b.name, ciudad: b.city, direccion: b.address, telefono: info.phone, especialidad: b.specialty || b.name, titulo: info.title };
  return text.replace(/\{(\w+)\}/g, (all, k: string) => values[k] ?? all);
}
/** "a, b, c" → ["a", "b", "c"]. */
export const listText = (text: string) => text.split(",").map((w) => w.trim()).filter(Boolean);

export type RichPart = { t: "text" | "b" | "em"; v: string } | { t: "br" };
/** Splits **bold**, *highlight* and line breaks; React renders the parts, so no HTML is ever injected. */
export function richParts(text: string): RichPart[] {
  return text.split("\n").flatMap((line, i): RichPart[] => [
    ...(i ? [{ t: "br" } as const] : []),
    ...line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).filter(Boolean).map((s): RichPart => (/^\*\*.+\*\*$/.test(s) ? { t: "b", v: s.slice(2, -2) } : /^\*.+\*$/.test(s) ? { t: "em", v: s.slice(1, -1) } : { t: "text", v: s })),
  ]);
}
