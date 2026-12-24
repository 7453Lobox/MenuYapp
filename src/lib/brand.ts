/**
 * Restaurant brand: everything that identifies one restaurant (name, logo, colors, contact, hours).
 * Edited in Super Admin → Marca and stored in site_settings "brand"; without a saved copy the factory values apply.
 * Pure, so the site, the panel, the tickets and the server share it.
 */
import { fullPhone } from "./country";
import { local } from "./money";

export type Brand = {
  name: string;
  /** Short line under the name in the footer, e.g. "Hamburguesas y asados". */
  tagline: string;
  /** What it sells, used in page titles: "Leña & Humo · Asados en Medellín". */
  specialty: string;
  slogan: string;
  /** Legal data of the business, the only source for the legal pages. Empty = not given yet. */
  legalName: string;
  nit: string;
  email: string;
  /** Address for legal notices. */
  notify: string;
  /** Address of the uploaded logo, or "" to show the name instead. */
  logo: string;
  /** Own colours; "" = the ones of the template. */
  primary: string;
  accent: string;
  address: string;
  city: string;
  region: string;
  /** Own Google Maps link; empty = built from the address. */
  mapUrl: string;
  /** International format, digits only: 573001234567. */
  whatsapp: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  /** Open days, 0 = Monday … 6 = Sunday. */
  days: number[];
  open: string;
  close: string;
  /** Instagram QR at the end of the receipts (Menú Digital QR). */
  igQr: boolean;
  igText: string;
};

export const DEFAULT_BRAND: Brand = {
  name: "Mi restaurante", tagline: "", specialty: "", slogan: "Sabor que se comparte",
  legalName: "", nit: "", email: "", notify: "",
  logo: "", primary: "", accent: "",
  address: "", city: "", region: "", mapUrl: "",
  whatsapp: "", instagram: "", facebook: "", tiktok: "",
  days: [0, 1, 2, 3, 4, 5, 6], open: "10:00", close: "20:00",
  igQr: true, igText: "¡Síguenos en Instagram!",
};

export const HEX = /^#[0-9a-f]{6}$/i;
const COLOR = /^(#[0-9a-f]{6})?$/i;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Identity card or NIT, with or without dots and check digit. */
export const NIT = /^\d[\d.]{4,14}(-\d)?$/;
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Social handle from what people paste: "@user", "user" or the full profile link. */
export const handle = (v: string) => (v.trim().replace(/^(https?:\/\/(www\.|m\.)?[^/]+|(www\.|m\.)?instagram\.com)\//i, "").split(/[/?#]/)[0] ?? "").replace(/^@/, "").replace(/[^\w.-]/g, "").slice(0, 60);
/** Why a pasted Instagram link is not valid, or "" (only instagram.com links or a user name). */
export const instagramError = (v: string) => {
  const t = v.trim();
  if (!t) return "";
  if (/[/:]/.test(t) && !/^(https?:\/\/)?(www\.|m\.)?instagram\.com\/@?[\w.]+\/?([?#].*)?$/i.test(t)) return "Pega el enlace del perfil, por ejemplo https://www.instagram.com/usuario";
  return /^@?[\w.]{1,30}$/.test(t) || /[/:]/.test(t) ? "" : "Ese usuario de Instagram no es válido";
};
/** WhatsApp as digits; a local mobile gets the code of the restaurant's country. */
export const waDigits = (v: string, code: string = local().country) => fullPhone(v, code);

/** Saved brand over the factory values; anything missing or invalid falls back to the factory value. */
export function normalizeBrand(v: unknown): Brand {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof Brand, unknown>>;
  const d = DEFAULT_BRAND;
  const req = (k: keyof Brand, max: number) => (typeof o[k] === "string" && (o[k] as string).trim() ? (o[k] as string).trim().slice(0, max) : (d[k] as string));
  const opt = (k: keyof Brand, max: number) => (typeof o[k] === "string" ? (o[k] as string).trim().slice(0, max) : (d[k] as string));
  const like = (k: keyof Brand, re: RegExp) => (typeof o[k] === "string" && re.test(o[k] as string) ? (o[k] as string) : (d[k] as string));
  const days = Array.isArray(o.days) ? [...new Set(o.days.filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b) : [];
  return {
    name: req("name", 40), tagline: opt("tagline", 60), specialty: opt("specialty", 60), slogan: req("slogan", 60),
    legalName: opt("legalName", 100), nit: NIT.test(opt("nit", 20)) ? opt("nit", 20) : "", email: EMAIL.test(opt("email", 120)) ? opt("email", 120) : "", notify: opt("notify", 140),
    logo: like("logo", /^(\/(api\/media|t)\/[\w./-]+)?$/), primary: like("primary", COLOR).toUpperCase(), accent: like("accent", COLOR).toUpperCase(),
    address: opt("address", 80), city: opt("city", 40), region: opt("region", 40), mapUrl: like("mapUrl", /^(https:\/\/\S{1,400})?$/),
    whatsapp: like("whatsapp", /^(\d{8,15})?$/),
    instagram: handle(opt("instagram", 200)), facebook: handle(opt("facebook", 200)), tiktok: handle(opt("tiktok", 200)),
    days: days.length ? days : d.days, open: like("open", TIME), close: like("close", TIME),
    igQr: typeof o.igQr === "boolean" ? o.igQr : d.igQr, igText: req("igText", 60),
  };
}

/* ---------- texts ---------- */
const DAY = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const DAY_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function daysLabel(days: number[]): string {
  const s = [...days].sort((a, b) => a - b);
  if (s.length === 7) return "Todos los días";
  if (s.length === 1) return cap(DAY[s[0]!]!);
  if (s.length > 2 && s.at(-1)! - s[0]! === s.length - 1) return `${cap(DAY[s[0]!]!)} a ${DAY[s.at(-1)!]}`;
  return cap(`${s.slice(0, -1).map((n) => DAY[n]).join(", ")} y ${DAY[s.at(-1)!]}`);
}
export function hourLabel(t: string, short = false): string {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return `${h % 12 || 12}${short && !m ? "" : `:${String(m).padStart(2, "0")}`} ${h < 12 ? "a. m." : "p. m."}`;
}
/** "300 123 4567" for Colombian numbers, "+34600111222" for the rest. */
export const phoneLabel = (wa: string) => (/^57\d{10}$/.test(wa) ? wa.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3") : `+${wa}`);
/** Slogan in three lines for the landing headline; the last word goes alone, highlighted. */
export function sloganLines(slogan: string): string[] {
  const w = slogan.replace(/[.!]+$/, "").split(/\s+/).filter(Boolean);
  const last = `${w.pop() ?? ""}.`, half = Math.floor(w.length / 2);
  return [w.slice(0, half).join(" "), w.slice(half).join(" "), last].filter(Boolean);
}

/** Texts and links derived from the brand, ready to show. */
export function brandInfo(b: Brand) {
  const wa = (text = `¡Hola ${b.name}! Quiero hacer un pedido. ¿Me ayudan?`) => `https://api.whatsapp.com/send?phone=${b.whatsapp}&text=${encodeURIComponent(text)}`;
  return {
    wa, phone: phoneLabel(b.whatsapp), upper: b.name.toUpperCase(), tagShort: b.tagline.split(" · ")[0] ?? "",
    title: [b.name, b.specialty && (b.city ? `${b.specialty} en ${b.city}` : b.specialty)].filter(Boolean).join(" · "),
    place: [b.city, b.region].filter(Boolean).join(", "),
    map: b.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([b.address, b.city, b.region].filter(Boolean).join(" "))}`,
    days: daysLabel(b.days), hours: `${daysLabel(b.days)} · ${hourLabel(b.open)} – ${hourLabel(b.close)}`, hoursShort: `${hourLabel(b.open, true)} – ${hourLabel(b.close, true)}`,
    instagram: b.instagram && `https://www.instagram.com/${b.instagram}/`, facebook: b.facebook && `https://www.facebook.com/${b.facebook}`, tiktok: b.tiktok && `https://www.tiktok.com/@${b.tiktok}`,
  };
}

/* ---------- colors ---------- */
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, "0")).join("")}`.toUpperCase(); };
const lum = (h: string) => { const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Things to check before saving (they do not block it). */
export function brandWarnings(b: Brand): string[] {
  const out: string[] = [];
  if (HEX.test(b.primary) && contrast(b.primary, "#FFFFFF") < 3) out.push("El color principal es muy claro: los textos en ese color se leerán mal sobre fondo blanco.");
  if (TIME.test(b.open) && b.open === b.close) out.push("La hora de apertura y la de cierre son iguales.");
  return out;
}

/* ---------- browser copy for tickets and printing (outside React) ---------- */
let current = DEFAULT_BRAND;
/** Browser only: the server handles several visitors and must use readBrand(). */
export const setCurrentBrand = (b: Brand) => { current = b; };
export const currentBrand = () => current;

/** Brand loaded by the restaurant's route, for the page titles. */
export const brandFrom = (matches: unknown): Brand =>
  (matches as { loaderData?: { brand?: Brand } }[] | undefined)?.find((m) => m.loaderData?.brand)?.loaderData?.brand ?? DEFAULT_BRAND;
