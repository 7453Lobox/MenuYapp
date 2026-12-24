/**
 * Printing from the till PC. Printer choices live on each computer (they are local devices).
 * With the "Conector de impresoras MenuyApp" running, tickets go straight to each printer in ESC/POS;
 * without it, the browser's print window opens as a fallback.
 */
import { toEscPos, toHtml, type CodePage, type Raster, type Ticket } from "./tickets";
import { lsKey } from "./tenant";
import { currentBrand } from "./brand";

export type PrinterTarget = { type: "system"; name: string } | { type: "network"; host: string; port: number };
export type PrinterRole = "receipt" | "kitchen" | "dispatch";
export type PrinterConfig = {
  useConnector: boolean;
  port: number;
  targets: Record<PrinterRole, PrinterTarget | null>;
  /** Characters per line: 48 for 80 mm paper, 32 for 58 mm. */
  width: Record<PrinterRole, 48 | 32>;
  copies: Record<PrinterRole, number>;
  codePage: CodePage;
  autoCut: boolean;
  openDrawer: boolean;
};
export const DEFAULT_PRINTERS: PrinterConfig = {
  useConnector: false,
  port: 17777,
  targets: { receipt: null, kitchen: null, dispatch: null },
  width: { receipt: 48, kitchen: 48, dispatch: 48 },
  copies: { receipt: 1, kitchen: 1, dispatch: 1 },
  codePage: "pc850",
  autoCut: true,
  openDrawer: true,
};
export const ROLE_NAME: Record<PrinterRole, string> = { receipt: "Comprobantes de caja", kitchen: "Comandas de cocina", dispatch: "Tickets de despacho" };

const KEY = "printers";
export function loadPrinters(): PrinterConfig {
  try {
    const raw = localStorage.getItem(lsKey(KEY));
    if (!raw) return structuredClone(DEFAULT_PRINTERS);
    const p = JSON.parse(raw) as Partial<PrinterConfig>;
    return {
      ...DEFAULT_PRINTERS, ...p,
      targets: { ...DEFAULT_PRINTERS.targets, ...p.targets },
      width: { ...DEFAULT_PRINTERS.width, ...p.width },
      copies: { ...DEFAULT_PRINTERS.copies, ...p.copies },
    };
  } catch { return structuredClone(DEFAULT_PRINTERS); }
}
export function savePrinters(c: PrinterConfig) { try { localStorage.setItem(lsKey(KEY), JSON.stringify(c)); } catch { /* ignore */ } }

const base = (c: PrinterConfig) => `http://127.0.0.1:${c.port}`;
export type ConnectorStatus = { ok: true; version: string; platform: string } | { ok: false };
export async function connectorStatus(c: PrinterConfig = loadPrinters()): Promise<ConnectorStatus> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const r = await fetch(`${base(c)}/status`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return { ok: false };
    const j = await r.json() as { version?: string; platform?: string };
    return { ok: true, version: j.version ?? "", platform: j.platform ?? "" };
  } catch { return { ok: false }; }
}
export async function listSystemPrinters(c: PrinterConfig = loadPrinters()): Promise<{ name: string; default: boolean }[]> {
  const r = await fetch(`${base(c)}/printers`);
  if (!r.ok) throw new Error("El conector no pudo listar las impresoras");
  const j = await r.json() as { printers?: { name: string; default?: boolean }[] };
  return (j.printers ?? []).map((p) => ({ name: p.name, default: !!p.default }));
}

function b64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function sendRaw(c: PrinterConfig, target: PrinterTarget, bytes: Uint8Array) {
  const r = await fetch(`${base(c)}/print`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, data: b64(bytes) }) });
  if (!r.ok) {
    let msg = "La impresora no respondió";
    try { msg = ((await r.json()) as { error?: string }).error || msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
}

const logoUrl = () => (currentBrand().logo ? new URL(currentBrand().logo, window.location.href).href : "");
const rasters = new Map<string, Promise<Raster | null>>();
/** Logo as a 1-bit raster for the thermal printer: 280 dots wide on 80 mm paper, 200 on 58 mm. */
export function logoRaster(width: number): Promise<Raster | null> {
  const dots = width >= 48 ? 280 : 200;
  const src = logoUrl();
  if (!src) return Promise.resolve(null);
  const key = `${dots}|${src}`;
  let r = rasters.get(key);
  if (!r) {
    r = new Promise<Raster | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const h = Math.round((img.naturalHeight / img.naturalWidth) * dots);
        const cv = document.createElement("canvas");
        cv.width = dots; cv.height = h;
        const g = cv.getContext("2d");
        if (!g) return resolve(null);
        g.fillStyle = "#fff"; g.fillRect(0, 0, dots, h);
        g.drawImage(img, 0, 0, dots, h);
        const px = g.getImageData(0, 0, dots, h).data;
        const bytesPerRow = Math.ceil(dots / 8);
        const data = new Uint8Array(bytesPerRow * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < dots; x++) {
          const k = (y * dots + x) * 4;
          // red and gold print black, white stays white
          if (0.299 * px[k]! + 0.587 * px[k + 1]! + 0.114 * px[k + 2]! < 185) data[y * bytesPerRow + (x >> 3)]! |= 0x80 >> (x & 7);
        }
        resolve({ bytesPerRow, height: h, data });
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    rasters.set(key, r);
  }
  return r;
}

/** Browser print window (one dialog). Used when there is no connector or no printer for that role. */
export function printInBrowser(tickets: Ticket[], width: 48 | 32 = 48) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open(); doc.write(toHtml(tickets, width, logoUrl())); doc.close();
  const go = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60_000); };
  // wait for the logo so it is on the printed page
  const imgs = [...doc.images].filter((i) => !i.complete).map((i) => new Promise((ok) => { i.onload = i.onerror = ok; }));
  void Promise.all(imgs).then(() => setTimeout(go, 50));
}

export type PrintResult = { via: "connector" | "browser" };
/** Prints a ticket on the printer chosen for its role, falling back to the browser. */
export async function printTicket(role: PrinterRole, ticket: Ticket, opts: { copies?: number } = {}): Promise<PrintResult> {
  const c = loadPrinters();
  const target = c.targets[role] ?? (role === "dispatch" ? c.targets.receipt : null);
  const width = c.width[role];
  const copies = Math.max(1, Math.min(3, opts.copies ?? c.copies[role]));
  if (c.useConnector && target) {
    const logo = ticket.logo ? await logoRaster(width) : null;
    const bytes = toEscPos(ticket, { width, codePage: c.codePage, cut: c.autoCut, drawer: c.openDrawer, logo });
    for (let k = 0; k < copies; k++) await sendRaw(c, target, k === 0 ? bytes : toEscPos({ ...ticket, drawer: false }, { width, codePage: c.codePage, cut: c.autoCut, drawer: false, logo }));
    return { via: "connector" };
  }
  printInBrowser(Array.from({ length: copies }, () => ticket), width);
  return { via: "browser" };
}
