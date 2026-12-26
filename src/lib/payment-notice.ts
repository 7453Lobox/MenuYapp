/** Payments by transfer: the proof, how long the review takes and the messages around it. Pure: panel, server and tests share it. */
import { cop } from "./money";
import { ACCOUNT_LABEL, type AccountKey } from "./provider";

export const REVIEW_HOURS = 48, PROOF_MAX = 2_000_000, PROOF_MONTHS = 12;
export const PROOF_OK = /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/;
export type Proof = { image?: string | undefined; whatsapp?: boolean | undefined };
export const methodName = (m: string) => ACCOUNT_LABEL[m as AccountKey] ?? (m === "wompi" ? "Wompi" : m.charAt(0).toUpperCase() + m.slice(1));
/** On the phone the screenshot is right there, so it has to be attached. */
export const isPhone = (ua: string) => /Mobi|Android|iPhone|iPad|iPod/i.test(ua);
export function proofError(p: Proof | undefined, phone: boolean): string {
  if (p?.image) return "";
  return phone ? "Adjunta la captura del comprobante." : p?.whatsapp ? "" : "Adjunta la captura o marca que la envías por WhatsApp.";
}
const DAY = 86_400_000, BOGOTA = 5 * 3_600_000;
/** 48 working hours: Saturday and Sunday do not count (Colombian time; public holidays are not known here). */
export function dueAt(from: string): string {
  let t = Date.parse(from) - BOGOTA, left = REVIEW_HOURS * 3_600_000;
  while (left > 0) {
    const next = (Math.floor(t / DAY) + 1) * DAY, dow = new Date(t).getUTCDay();
    if (dow === 0 || dow === 6) { t = next; continue; }
    const step = Math.min(left, next - t); t += step; left -= step;
  }
  return new Date(t + BOGOTA).toISOString();
}
/** What the restaurant sends by WhatsApp. It never says where our panel is. */
export const noticeText = (d: { restaurant: string; concept: string; amount: number; method: string; reference: string; attached: boolean }) =>
  `Hola, MenuYApp. ${d.attached ? "Envié el comprobante de mi pago en la plataforma." : "Hice mi pago y te envío la captura del comprobante por aquí."}\nRestaurante: ${d.restaurant}\nConcepto: ${d.concept}\nMonto: ${cop(d.amount)} COP\nMedio: ${methodName(d.method)}\nReferencia: ${d.reference}`;

export type Thanks = { subject: string; body: string; tips: string[]; offer: boolean };
export const DEFAULT_THANKS: Thanks = {
  subject: "Pago confirmado: gracias por elegir MenuYApp",
  body: "Hola, {nombre}:\n\n¡Gracias por elegir MenuYApp! Confirmamos tu pago y ya está activo en {restaurante}:\n{plan}\n\nUn consejo para tu negocio: {consejo}\n\n{producto}\n\nSi necesitas ayuda, escríbenos. ¡Que vendas mucho!",
  tips: [
    "Pon el código QR en cada mesa y también en la entrada, para que vean tu carta antes de sentarse.",
    "Ponle tu mejor foto al plato que más ganancia te deja: es lo primero que miran tus clientes.",
    "Arma un combo con bebida o postre. Es una forma sencilla de subir el valor de cada pedido.",
    "Comparte el enlace de tu carta en la biografía de Instagram y en los estados de WhatsApp.",
    "Marca los platos agotados apenas se acaben. Evitas pedidos que luego tienes que cancelar.",
    "Mira cada semana en tu panel qué plato se vende menos y cámbiale la foto, el nombre o el precio.",
  ],
  offer: true,
};
export function normalizeThanks(v: unknown): Thanks {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Thanks>, D = DEFAULT_THANKS;
  const tips = Array.isArray(o.tips) ? o.tips.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 300)).filter(Boolean).slice(0, 20) : D.tips;
  return { subject: (typeof o.subject === "string" && o.subject.replace(/[\r\n]+/g, " ").trim().slice(0, 120)) || D.subject, body: (typeof o.body === "string" && o.body.trim().slice(0, 2000)) || D.body, tips: tips.length ? tips : D.tips, offer: o.offer !== false };
}
export type ThanksData = { name: string; restaurant: string; plan: string; turn: number; product: { name: string; desc: string; price: number } | null };
export function thanksText(t: Thanks, d: ThanksData): { subject: string; text: string } {
  const p = t.offer ? d.product : null;
  const put: Record<string, string> = { nombre: d.name || d.restaurant, restaurante: d.restaurant, plan: d.plan, consejo: t.tips[Math.abs(d.turn) % t.tips.length]!,
    producto: p ? `También te puede servir ${p.name}: ${p.desc} Cuesta ${cop(p.price)} al mes y lo enciendes en tu panel, en Suscripción.` : "" };
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (all, k: string) => put[k] ?? all);
  return { subject: fill(t.subject).replace(/[\r\n]+/g, " "), text: fill(t.body).replace(/\n{3,}/g, "\n\n").trim() };
}
export const askAgainText = (d: { name: string; restaurant: string; reference: string; note: string; rejected: boolean }) => ({
  subject: d.rejected ? "No pudimos confirmar tu pago" : "Necesitamos otra captura de tu pago",
  text: `Hola, ${d.name || d.restaurant}:\n\n${d.rejected ? "Revisamos tu pago y no pudimos confirmarlo." : "Recibimos tu aviso de pago, pero necesitamos otra captura del comprobante."}\nMotivo: ${d.note}\nReferencia: ${d.reference}\n\n${d.rejected ? "Entra a tu panel, en Suscripción, para intentarlo de nuevo. Si crees que es un error, respóndenos y lo revisamos contigo." : "Entra a tu panel, en Suscripción, y adjúntala en «Corregir o reintentar»."}`,
});
