/**
 * How to open WhatsApp after an order without losing the shop page.
 * - tab: computers. WhatsApp Web opens in a new tab.
 * - app: iPhone and iPad. The app's own link leaves the page where it is (the https link would replace it).
 * - link: Android, where the https link already opens the app, and browsers inside other apps (Instagram, Facebook), which only handle https.
 */
export type Handoff = "tab" | "app" | "link";
export function handoff(n: { userAgent: string; platform?: string; maxTouchPoints?: number }): Handoff {
  const ua = n.userAgent;
  if (/FBAN|FBAV|Instagram|musical_ly|TikTok|; wv\)|Line\//i.test(ua)) return "link";
  if (/iP(hone|ad|od)/.test(ua) || (n.platform === "MacIntel" && (n.maxTouchPoints ?? 0) > 1)) return "app";
  return /Android|Mobile/i.test(ua) ? "link" : "tab";
}
export const appLink = (url: string) => url.replace(/^https:\/\/api\.whatsapp\.com\/send/, "whatsapp://send");

/** Orders of this phone, kept until they are delivered and the customer closes the notice. */
export type SentOrder = { code: string; url: string; at: number; token?: string };
export const SENT_KEY = "sent";
export const SENT_EVENT = "my-order-sent";
/** `?pedido=<token>` in the address opens the notice on any phone: it is the link that goes in the WhatsApp message. */
export const TRACK_PARAM = "pedido";
export const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEEP = 24 * 3_600_000, MAX = 5;
/** Newest first. Anything old or strange is dropped. */
export function parseSent(raw: string | null, now = Date.now()): SentOrder[] {
  try {
    const v = JSON.parse(raw ?? "null") as unknown;
    return (Array.isArray(v) ? v : [v]).flatMap((x): SentOrder[] => {
      const s = x as Partial<SentOrder> | null;
      return s && typeof s.code === "string" && typeof s.url === "string" && s.url.startsWith("https://api.whatsapp.com/") && typeof s.at === "number" && now - s.at < KEEP
        ? [{ code: s.code, url: s.url, at: s.at, ...(typeof s.token === "string" && TOKEN.test(s.token) ? { token: s.token } : {}) }] : [];
    }).sort((a, b) => b.at - a.at).slice(0, MAX);
  } catch { return []; }
}
export const addSent = (list: SentOrder[], o: SentOrder): SentOrder[] => [o, ...list.filter((x) => x.code !== o.code)].slice(0, MAX);
