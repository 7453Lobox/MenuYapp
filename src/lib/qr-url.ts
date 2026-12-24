/** Table QR codes open the menu page directly. `site` is the address of the restaurant: https://menuyapp.com/r/slug */
export const defaultQrUrl = (site: string) => `${site}/carta`;
export const QR_FOREIGN_MSG = "Solo se pueden generar códigos QR de la página del restaurante";

/** Accepts a full URL or a path; only pages of this restaurant are allowed. */
export function resolveQrUrl(input: string, site: string): { ok: true; url: string } | { ok: false; error: string } {
  const raw = input.trim();
  if (!raw) return { ok: true, url: defaultQrUrl(site) };
  const base = new URL(site);
  let u: URL;
  try {
    if (/^https?:\/\//i.test(raw)) u = new URL(raw);
    else if (/^[^/#?]+\.[a-z]{2,}(:\d+)?(\/|$|[#?])/i.test(raw)) u = new URL(`${base.protocol}//${raw}`);
    else if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return { ok: false, error: QR_FOREIGN_MSG };
    else u = new URL(`${base.pathname.replace(/\/$/, "")}${/^[/#?]/.test(raw) ? raw : `/${raw}`}`, base);
  } catch {
    return { ok: false, error: "Dirección no válida" };
  }
  const home = base.pathname.replace(/\/$/, "");
  if (u.host !== base.host || (u.pathname !== home && !u.pathname.startsWith(`${home}/`))) return { ok: false, error: QR_FOREIGN_MSG };
  u.protocol = base.protocol;
  return { ok: true, url: u.toString() };
}

/** QR of one table: the same link with ?mesa=N, so "Tu pedido" opens with that table chosen. */
export function tableUrl(url: string, table: number): string {
  try { const u = new URL(url); u.searchParams.set("mesa", String(table)); return u.toString(); } catch { return url; }
}
/** Table number from a ?mesa= value, or null when it isn't a valid table number. */
export const tableFromParam = (v: string | null | undefined) => (v && /^\d{1,2}$/.test(v.trim()) && Number(v) > 0 ? String(Number(v)) : null);
