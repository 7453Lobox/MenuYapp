/**
 * Cookies and browser storage of the public site, and what the visitor allowed.
 * Anything new saved in the visitor's browser must be listed here (the cookie policy shows this list) and, if it is not
 * necessary, written only when `allowed(…)` says so.
 */
import { lsKey } from "./tenant";

export type ConsentCat = "prefs" | "client";
export type Consent = { v: number; at: number; prefs: boolean; client: boolean };

export const CONSENT_KEY = "my-consent";
export const CONSENT_EVENT = "my-consent-changed";
export const CONSENT_OPEN = "my-consent-open";
/** Raise it when a new purpose is added, so everybody is asked again. */
const VERSION = 1;
const YEAR = 365 * 86_400_000;

export const CONSENT_CATS: { id: ConsentCat | "need"; name: string; help: string; items: { key: string; use: string; time: string }[] }[] = [
  { id: "need", name: "Necesarias", help: "Hacen funcionar el carrito, el pedido y el ingreso del equipo. No se pueden apagar.", items: [
    { key: "cart", use: "Guarda los platos de tu pedido.", time: "Hasta que lo envíes o lo vacíes" },
    { key: "mesa", use: "Recuerda la mesa cuando entras con el QR.", time: "Hasta cerrar la pestaña" },
    { key: "sede", use: "Recuerda la sede cuando entras con su enlace o QR.", time: "Hasta cerrar la pestaña" },
    { key: "sent", use: "Muestra el número del pedido que acabas de registrar.", time: "Hasta cerrar la pestaña" },
    { key: CONSENT_KEY, use: "Recuerda tu decisión sobre las cookies.", time: "12 meses" },
    { key: "my_sede", use: "Recuerda la sede que el equipo eligió en el panel. No se usa con los clientes.", time: "12 meses" },
    { key: "my_session", use: "Mantiene la sesión del equipo del restaurante. No se usa con los clientes.", time: "12 horas" },
  ] },
  { id: "prefs", name: "Preferencias", help: "Recuerdan cómo te gusta ver la página.", items: [
    { key: "theme", use: "Recuerda el tema claro, oscuro o de la marca.", time: "Hasta que lo borres" },
    { key: "mute", use: "Recuerda si apagaste los sonidos.", time: "Hasta que lo borres" },
    { key: "lang", use: "Recuerda el idioma que elegiste.", time: "Hasta que lo borres" },
  ] },
  { id: "client", name: "Recordar mis datos", help: "Llena tu nombre, celular y dirección en el próximo pedido. Solo se guardan en este equipo.", items: [
    { key: "client", use: "Guarda tu nombre, celular y dirección.", time: "Hasta que lo borres" },
  ] },
];

export function parseConsent(raw: string | null, now = Date.now()): Consent | null {
  try {
    const c = JSON.parse(raw ?? "null") as Partial<Consent> | null;
    if (!c || c.v !== VERSION || typeof c.at !== "number" || now - c.at > YEAR) return null;
    return { v: VERSION, at: c.at, prefs: c.prefs === true, client: c.client === true };
  } catch { return null; }
}
export const readConsent = (): Consent | null => { try { return parseConsent(localStorage.getItem(CONSENT_KEY)); } catch { return null; } };

/** With the legal pages off there is no notice to accept, and the site works as before. Browser only. */
let required = true;
export const setConsentRequired = (v: boolean) => { required = v; };
export const allowed = (cat: ConsentCat) => !required || !!readConsent()?.[cat];

/** Saves the decision and deletes what was stored under a permission that is not given. */
export function saveConsent(c: Record<ConsentCat, boolean>) {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: VERSION, at: Date.now(), prefs: c.prefs, client: c.client } satisfies Consent));
    for (const g of CONSENT_CATS) if (g.id !== "need" && !c[g.id]) for (const i of g.items) localStorage.removeItem(lsKey(i.key));
  } catch { /* storage blocked: nothing is kept */ }
  window.dispatchEvent(new Event(CONSENT_EVENT));
}
export const openConsent = () => window.dispatchEvent(new Event(CONSENT_OPEN));
