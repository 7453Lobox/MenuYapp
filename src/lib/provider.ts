/**
 * Who sells and charges the subscription (not the restaurant): name, WhatsApp and the accounts for transfers.
 * Edited in Super Admin → Cobros y contacto and stored in site_settings "provider".
 * Pure, so the panel, the server and the tests share it.
 */
import { phoneLabel, waDigits } from "./brand";

export const ACCOUNT_KEYS = ["breb", "nequi", "bancolombia", "daviplata"] as const;
export type AccountKey = (typeof ACCOUNT_KEYS)[number];
export const ACCOUNT_LABEL: Record<AccountKey, string> = { breb: "Bre-B", nequi: "Nequi", bancolombia: "Bancolombia", daviplata: "Daviplata" };
/** `on`: offered in Pagos. Without a number the client is told to ask for it by WhatsApp. */
export type ProviderAccount = { on: boolean; number: string; holder: string; /** Bre-B only: picture of the QR of the key. */ qr?: string };
/** Who answers before the law. Shown in the legal pages of the site: an empty one is simply not mentioned. */
export const LEGAL_KEYS = ["name", "id", "address", "city", "phone"] as const;
export type LegalKey = (typeof LEGAL_KEYS)[number];
export const LEGAL_LABEL: Record<LegalKey, string> = { name: "Nombre completo o razón social", id: "NIT o cédula", address: "Dirección", city: "Ciudad y país", phone: "Teléfono" };
export type Provider = { name: string; whatsapp: string; legal: Record<LegalKey, string>; accounts: Record<AccountKey, ProviderAccount> };

const empty = (): ProviderAccount => ({ on: true, number: "", holder: "" });
/** Factory key of the platform and its QR. They go together: another key never shows this picture. */
const BREB: ProviderAccount = { on: true, number: "5425537", holder: "", qr: "/pay/breb-5425537.png" };
/** An uploaded picture or one of the files of the site. */
export const QR_OK = /^(\/pay\/[\w-]+\.png|data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+)$/, QR_MAX = 400_000;
export const DEFAULT_PROVIDER: Provider = { name: "MenuYApp", whatsapp: "573022525442", legal: { name: "", id: "", address: "", city: "", phone: "" }, accounts: { breb: { ...BREB }, nequi: empty(), bancolombia: empty(), daviplata: empty() } };

/** Saved data over the factory values. `env` (PAY_NEQUI…) only counts while nothing has been saved. */
export function normalizeProvider(v: unknown, env: Partial<Record<AccountKey, string | undefined>> = {}): Provider {
  const saved = !!v && typeof v === "object";
  const o = (saved ? v : {}) as { name?: unknown; whatsapp?: unknown; legal?: unknown; accounts?: unknown };
  const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const wa = waDigits(text(o.whatsapp, 30), "CO");
  const acc = (o.accounts && typeof o.accounts === "object" ? o.accounts : {}) as Partial<Record<AccountKey, Partial<ProviderAccount>>>;
  const law = (o.legal && typeof o.legal === "object" ? o.legal : {}) as Partial<Record<LegalKey, unknown>>;
  const qr = typeof acc.breb?.qr === "string" && acc.breb.qr.length <= QR_MAX && QR_OK.test(acc.breb.qr) ? acc.breb.qr : "";
  return {
    // The name was saved with a wrong capital letter before.
    name: text(o.name, 40).replace(/^menuyapp$/i, DEFAULT_PROVIDER.name) || DEFAULT_PROVIDER.name,
    whatsapp: /^\d{10,15}$/.test(wa) ? wa : DEFAULT_PROVIDER.whatsapp,
    legal: Object.fromEntries(LEGAL_KEYS.map((k) => [k, text(law[k], 120)])) as Provider["legal"],
    accounts: Object.fromEntries(ACCOUNT_KEYS.map((k) => [k, k === "breb" ? (acc.breb ? { on: acc.breb.on !== false, number: text(acc.breb.number, 80), holder: text(acc.breb.holder, 80), qr: qr === BREB.qr && text(acc.breb.number, 80) !== BREB.number ? "" : qr } : { ...BREB }) : saved
      ? { on: acc[k]?.on !== false, number: text(acc[k]?.number, 80), holder: text(acc[k]?.holder, 80) }
      : { ...empty(), number: text(env[k], 80) }])) as Provider["accounts"],
  };
}

export const providerWa = (p: Provider, text?: string) => `https://api.whatsapp.com/send?phone=${p.whatsapp}${text ? `&text=${encodeURIComponent(text)}` : ""}`;
/** What the client reads in Pagos next to the method, or "" when there is no number yet. */
export const accountText = (a: ProviderAccount) => (a.number ? [a.number, a.holder && `a nombre de ${a.holder}`].filter(Boolean).join(" · ") : "");

/** What changed, shown before saving: these are the accounts where the money goes. */
export function providerDiff(a: Provider, b: Provider): string[] {
  const out: string[] = [];
  const cmp = (label: string, x: string, y: string) => { if (x !== y) out.push(`${label}: ${x || "vacío"} → ${y || "vacío"}`); };
  cmp("Nombre", a.name, b.name);
  cmp("WhatsApp", phoneLabel(a.whatsapp), phoneLabel(b.whatsapp));
  for (const k of LEGAL_KEYS) cmp(LEGAL_LABEL[k], a.legal[k], b.legal[k]);
  for (const k of ACCOUNT_KEYS) {
    const x = a.accounts[k], y = b.accounts[k], n = ACCOUNT_LABEL[k];
    if (x.on !== y.on) out.push(`${n}: ${y.on ? "se ofrece" : "se oculta"}`);
    cmp(`${n} · cuenta`, x.number, y.number);
    cmp(`${n} · titular`, x.holder, y.holder);
    if ((x.qr ?? "") !== (y.qr ?? "")) out.push(`${n} · QR: ${!y.qr ? "se quita" : x.qr ? "se cambia" : "se agrega"}`);
  }
  return out;
}
/** Things to check before saving (they do not block it). */
export function providerWarnings(p: Provider): string[] {
  const out: string[] = [];
  const gone = LEGAL_KEYS.filter((k) => !p.legal[k]).map((k) => LEGAL_LABEL[k].toLowerCase());
  if (gone.length) out.push(`Datos legales sin llenar: ${gone.join(", ")}. La ley pide mostrarlos en las páginas legales de tu web.`);
  const on = ACCOUNT_KEYS.filter((k) => p.accounts[k].on);
  if (!on.length) out.push("No queda ningún método por transferencia: solo se podrá pagar con Wompi, si está activado.");
  for (const k of on) {
    if (!p.accounts[k].number) out.push(`${ACCOUNT_LABEL[k]} no tiene cuenta: el cliente tendrá que pedirla por WhatsApp.`);
    else if (k === "breb" && !p.accounts[k].qr) out.push("Bre-B no tiene QR: el cliente solo podrá pagar copiando la llave.");
    if (p.accounts[k].number && !p.accounts[k].holder) out.push(`${ACCOUNT_LABEL[k]} no tiene titular: conviene mostrarlo para que el cliente verifique a quién le paga.`);
  }
  return out;
}
