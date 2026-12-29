/**
 * State of the contracted service, managed in Super Admin → Plan y sitio → Gestionar. Stored in site_settings "service".
 * - active / trial: everything in the plan works.
 * - suspended: the site keeps working as Digital Esencial (menu and WhatsApp orders); the panel is closed for the team.
 * - closed: site and panel are closed. Nothing is erased, so it can be restored.
 * Maintenance is separate: it only covers the public site, and the panel keeps working.
 * Pure, so the site, the panel and the server share it.
 */
import { normalizeMode, type SiteMode } from "./billing";
import { dayIn } from "./zone";

export type ServiceState = "active" | "trial" | "suspended" | "closed";
export const STATE_LABEL: Record<ServiceState, string> = { active: "Activo", trial: "En prueba", suspended: "Suspendido", closed: "Eliminado" };

export type Service = {
  state: ServiceState;
  /** Day of the last change of state (YYYY-MM-DD), or "". */
  since: string;
  /** Last day of the trial, or "". The day after, the panel only lets the owner choose a plan. */
  trialEnds: string;
  /** Why it was suspended and what the restaurant has to do; shown when they try to enter the panel. */
  reason: string;
  action: string;
  /** Expected day of reactivation, or "". */
  until: string;
  maintenance: boolean;
  maintTitle: string;
  maintText: string;
};
export const DEFAULT_SERVICE: Service = {
  state: "active", since: "", trialEnds: "", reason: "", action: "", until: "",
  maintenance: false,
  maintTitle: "Estamos preparando algo mejor",
  maintText: "Nuestra página está temporalmente fuera de servicio por mantenimiento. La estamos mejorando para que hacer tu pedido sea más fácil y rápido.",
};
export const SUSPEND_REASONS = ["Mensualidad pendiente de pago", "Renovación anual pendiente", "Terminó el período de prueba", "Pausa solicitada por el restaurante"];
export const SUSPEND_ACTION = "Realiza el pago pendiente y envía el comprobante por WhatsApp para reactivar tus servicios.";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar day; "" is also accepted when the date is optional. */
export const isDay = (v: string) => ISO.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

export function normalizeService(v: unknown): Service {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof Service, unknown>>, d = DEFAULT_SERVICE;
  const str = (k: keyof Service, max: number) => (typeof o[k] === "string" ? (o[k] as string).trim().slice(0, max) : "");
  const date = (k: keyof Service) => { const x = str(k, 10); return isDay(x) ? x : ""; };
  return {
    state: typeof o.state === "string" && o.state in STATE_LABEL ? (o.state as ServiceState) : d.state,
    since: date("since"), trialEnds: date("trialEnds"), until: date("until"),
    reason: str("reason", 200), action: str("action", 300),
    maintenance: o.maintenance === true,
    maintTitle: str("maintTitle", 80) || d.maintTitle, maintText: str("maintText", 400) || d.maintText,
  };
}

/** Panel closed for everyone but the SuperAdmin. */
export const panelLocked = (s: Pick<Service, "state">) => s.state === "suspended" || s.state === "closed";
export type PublicState = "open" | "maintenance" | "closed";
/** What visitors see. Closing the site wins over maintenance. */
export const publicState = (s: Pick<Service, "state" | "maintenance">): PublicState => (s.state === "closed" ? "closed" : s.maintenance ? "maintenance" : "open");
/** Suspended = Digital Esencial: a "Menú + Landing" site is reduced to the menu, so customers can still order. */
export const effectiveMode = (s: Pick<Service, "state">, plan: string, mode: string | null | undefined): SiteMode =>
  s.state === "suspended" ? normalizeMode("esencial", normalizeMode(plan, mode)) : normalizeMode(plan, mode);

/** Message for the team when the panel is closed. */
type LockText = { state: "suspended" | "closed"; reason: string; action: string; until: string };
/** `provider`: who to write to. */
export type LockInfo = LockText & { provider: { name: string; whatsapp: string } };
export const lockInfo = (s: Service): LockText | null =>
  s.state === "suspended" ? { state: "suspended", reason: s.reason || "Servicio en pausa", action: s.action || SUSPEND_ACTION, until: s.until }
    : s.state === "closed" ? { state: "closed", reason: "", action: "", until: "" } : null;
export const LOCKED_MSG = "Los servicios del panel están suspendidos";
export const dayLabel = (iso: string) => (isDay(iso) ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");
/** Today where the restaurant is, YYYY-MM-DD. */
export const today = (now: Date = new Date()) => dayIn(now);
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Trial days are added to the current trial, or to today when there is none running. */
export const extendTrial = (s: Pick<Service, "state" | "trialEnds">, days: number, now: Date = new Date()) => {
  const t = today(now);
  return addDays(s.state === "trial" && s.trialEnds > t ? s.trialEnds : t, days);
};

/** In trial, or stopped before buying a plan. Buying one, or the Super Admin activating it, clears `trialEnds`. */
export const beforePlan = (s: Pick<Service, "state" | "trialEnds">) => s.state === "trial" || (s.state === "suspended" && !!s.trialEnds);

export const TRIAL_OVER = "Terminó el período de prueba";
/** Days the public menu stays open after a trial ends without a plan. */
export const TRIAL_GRACE = 7;
/** State in force today: a trial that ended without a plan is a suspension, and after the grace days the public menu pauses. */
export function inForce(s: Service, now: Date = new Date()): Service {
  if (s.state !== "trial" || !s.trialEnds || today(now) <= s.trialEnds) return s;
  const pause = today(now) > addDays(s.trialEnds, TRIAL_GRACE);
  return { ...s, state: "suspended", reason: TRIAL_OVER, action: "Elige tu plan para seguir usando el panel. Tu carta, tus pedidos y tus ventas están guardados.",
    ...(pause ? { maintenance: true, maintTitle: "Carta en pausa", maintText: "Este menú digital está en pausa por ahora. Comunícate directamente con el restaurante." } : {}) };
}
