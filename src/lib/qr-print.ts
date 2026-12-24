/**
 * Printable QR cards for the tables: one design drawn on a canvas, used for the panel preview,
 * the PDF (US Letter landscape, two cards per sheet) and the ZIP with one sheet per pair of tables.
 */
import QRCode from "qrcode";
import { tableUrl } from "./qr-url";

export type CardOptions = {
  url: string;
  host: string;
  logo: string;
  name: string;
  /** Table number printed on the card, or null for no number. */
  table: number | null;
  /** Adds the NFC zone with its "tap your phone" message. */
  nfc: boolean;
  color: string;
};

/** Card size on paper (mm) and render density: 12 px per mm ≈ 305 dpi. */
export const CARD_MM = { w: 122, h: 183 } as const;
const PX = 12;
const W = CARD_MM.w * PX;
const H = CARD_MM.h * PX;
const RED = "#D91A1A";
const INK = "#141110";
const MUTED = "#4B5563";

/** Sheets for printing: two cards per sheet. An odd last table fills both halves of its sheet. */
export function tableSheets(from: number, to: number): [number, number][] {
  const out: [number, number][] = [];
  for (let t = from; t <= to; t += 2) out.push([t, t + 1 <= to ? t + 1 : t]);
  return out;
}
export const sheetFileName = ([a, b]: [number, number]) => (a === b ? `QR-Mesa-${pad(a)}.pdf` : `QR-Mesas-${pad(a)}-${pad(b)}.pdf`);
const pad = (n: number) => String(n).padStart(2, "0");

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(src: string) {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("No se pudo cargar el logo"));
      img.src = src;
    });
    imageCache.set(src, p);
    p.catch(() => imageCache.delete(src));
  }
  return p;
}

async function fontsReady() {
  try {
    await Promise.all(["900 80px Montserrat", "800 48px Montserrat", "500 38px 'DM Sans'"].map((f) => document.fonts.load(f)));
  } catch { /* system fonts are an acceptable fallback */ }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Phone with contactless waves: the usual "tap here" mark next to an NFC tag. */
function drawNfcIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.strokeStyle = RED; ctx.fillStyle = RED; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.lineWidth = s * 0.075;
  const pw = s * 0.42, ph = s * 0.72, px = cx - s * 0.36, py = cy - ph / 2;
  roundRect(ctx, px, py, pw, ph, s * 0.08); ctx.stroke();
  ctx.beginPath(); ctx.arc(px + pw / 2, py + ph - s * 0.09, s * 0.035, 0, Math.PI * 2); ctx.fill();
  for (let k = 0; k < 3; k++) {
    const r = s * (0.16 + k * 0.13);
    ctx.beginPath(); ctx.arc(px + pw + s * 0.02, cy, r, -Math.PI / 4, Math.PI / 4); ctx.stroke();
  }
  ctx.restore();
}

/** Draws one card. Sizes adapt so the QR stays as large as possible with the optional parts. */
export async function renderCard(o: CardOptions): Promise<HTMLCanvasElement> {
  await fontsReady();
  const qr = document.createElement("canvas");
  const [logo] = await Promise.all([
    loadImage(o.logo).catch(() => null),
    QRCode.toCanvas(qr, o.table != null ? tableUrl(o.url, o.table) : o.url, { errorCorrectionLevel: "M", margin: 0, width: 1200, color: { dark: o.color, light: "#ffffff" } }),
  ]);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#E5E7EB"; ctx.lineWidth = 4;
  roundRect(ctx, 2, 2, W - 4, H - 4, 10 * PX); ctx.stroke();
  // Brand line along the top edge.
  ctx.save(); roundRect(ctx, 2, 2, W - 4, H - 4, 10 * PX); ctx.clip(); ctx.fillStyle = RED; ctx.fillRect(0, 0, W, 2.2 * PX); ctx.restore();

  const LOGO = 28 * PX, NAME = 7 * PX, SUB = 4 * PX, TABLE = o.table != null ? 15 * PX : 0, NFC = o.nfc ? 19 * PX : 0, HOST = 3.6 * PX;
  const GAP = 4 * PX;
  const fixed = 12 * PX + LOGO + GAP * 0.6 + NAME + GAP * 0.3 + SUB + GAP + GAP + (TABLE ? TABLE + GAP : 0) + (NFC ? NFC + GAP : 0) + HOST + 9 * PX;
  const qrBox = Math.min(84 * PX, H - fixed, W - 22 * PX);
  const slack = Math.max(0, H - fixed - qrBox);
  let y = 12 * PX + slack * 0.5;

  if (logo) {
    const k = Math.min((58 * PX) / logo.naturalWidth, LOGO / logo.naturalHeight);
    const lw = logo.naturalWidth * k, lh = logo.naturalHeight * k;
    ctx.drawImage(logo, (W - lw) / 2, y + (LOGO - lh) / 2, lw, lh);
  }
  y += LOGO + GAP * 0.6;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  ctx.fillStyle = INK; ctx.font = `900 ${NAME}px Montserrat, system-ui, sans-serif`;
  ctx.fillText(o.name, W / 2, y);
  y += NAME + GAP * 0.3;
  ctx.fillStyle = "#374151"; ctx.font = `500 ${SUB * 0.92}px 'DM Sans', system-ui, sans-serif`;
  ctx.fillText("Escanea con la cámara de tu celular para ordenar", W / 2, y);
  y += SUB + GAP;

  const qx = (W - qrBox) / 2;
  ctx.strokeStyle = "#E5E7EB"; ctx.lineWidth = 4;
  roundRect(ctx, qx, y, qrBox, qrBox, 6 * PX); ctx.stroke();
  const inner = qrBox - 12 * PX;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, qx + 6 * PX, y + 6 * PX, inner, inner);
  ctx.imageSmoothingEnabled = true;
  y += qrBox + GAP;

  if (o.table != null) {
    const label = "MESA", num = String(o.table);
    ctx.font = `800 ${5 * PX}px Montserrat, system-ui, sans-serif`;
    const lw = ctx.measureText(label).width;
    ctx.font = `900 ${10.5 * PX}px Montserrat, system-ui, sans-serif`;
    const nw = ctx.measureText(num).width;
    const bw = lw + nw + 16 * PX, bx = (W - bw) / 2;
    ctx.fillStyle = RED; roundRect(ctx, bx, y, bw, TABLE, TABLE / 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.font = `800 ${5 * PX}px Montserrat, system-ui, sans-serif`;
    ctx.fillText(label, bx + 6 * PX, y + TABLE / 2 + 0.4 * PX);
    ctx.font = `900 ${10.5 * PX}px Montserrat, system-ui, sans-serif`;
    ctx.fillText(num, bx + 10 * PX + lw, y + TABLE / 2 + 0.6 * PX);
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    y += TABLE + GAP;
  }

  if (o.nfc) {
    const bw = W - 22 * PX, bx = 11 * PX;
    ctx.fillStyle = "#F6F0E6"; roundRect(ctx, bx, y, bw, NFC, 5 * PX); ctx.fill();
    ctx.setLineDash([2 * PX, 1.4 * PX]); ctx.strokeStyle = RED; ctx.lineWidth = 3;
    roundRect(ctx, bx, y, bw, NFC, 5 * PX); ctx.stroke(); ctx.setLineDash([]);
    drawNfcIcon(ctx, bx + 13 * PX, y + NFC / 2, 15 * PX);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = INK; ctx.font = `800 ${4.6 * PX}px Montserrat, system-ui, sans-serif`;
    ctx.fillText("Acerca tu teléfono aquí", bx + 25 * PX, y + NFC / 2 - 0.6 * PX);
    ctx.fillStyle = MUTED; ctx.font = `500 ${3.3 * PX}px 'DM Sans', system-ui, sans-serif`;
    ctx.fillText("y abre la carta al instante (NFC)", bx + 25 * PX, y + NFC / 2 + 4.4 * PX);
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    y += NFC + GAP;
  }

  ctx.fillStyle = MUTED; ctx.font = `500 ${HOST * 0.9}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.fillText(o.host, W / 2, y);
  return c;
}

/** One US Letter landscape page with two cards and a dashed cut line between them. */
async function addSheet(pdf: import("jspdf").jsPDF, cards: [HTMLCanvasElement, HTMLCanvasElement]) {
  const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
  const gap = 16, x0 = (pw - (CARD_MM.w * 2 + gap)) / 2, y0 = (ph - CARD_MM.h) / 2;
  cards.forEach((c, i) => pdf.addImage(c.toDataURL("image/png"), "PNG", x0 + i * (CARD_MM.w + gap), y0, CARD_MM.w, CARD_MM.h, undefined, "FAST"));
  pdf.setDrawColor(170); pdf.setLineWidth(0.25); pdf.setLineDashPattern([2, 2], 0);
  pdf.line(pw / 2, 6, pw / 2, ph - 6);
  pdf.setLineDashPattern([], 0);
  pdf.setFontSize(7); pdf.setTextColor(150);
  pdf.text("Recorta por la línea punteada", pw / 2, ph - 3, { align: "center" });
}

async function newPdf() {
  const { jsPDF } = await import("jspdf");
  return new jsPDF({ orientation: "landscape", unit: "mm", format: "letter", compress: true });
}

/** PDF with one sheet per pair of cards. */
export async function buildPdf(base: Omit<CardOptions, "table">, pairs: [number | null, number | null][]): Promise<Blob> {
  const pdf = await newPdf();
  for (let i = 0; i < pairs.length; i++) {
    if (i > 0) pdf.addPage("letter", "landscape");
    const [a, b] = pairs[i]!;
    const ca = await renderCard({ ...base, table: a });
    const cb = a === b ? ca : await renderCard({ ...base, table: b });
    await addSheet(pdf, [ca, cb]);
  }
  return pdf.output("blob");
}

/** ZIP with one PDF per sheet (two tables each) plus one PDF with every sheet, ready to print. */
export async function buildTablesZip(base: Omit<CardOptions, "table">, tables: number, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const { zipSync } = await import("fflate");
  const sheets = tableSheets(1, tables);
  const files: Record<string, Uint8Array> = {};
  const all = await newPdf();
  for (let i = 0; i < sheets.length; i++) {
    const [a, b] = sheets[i]!;
    const ca = await renderCard({ ...base, table: a });
    const cb = a === b ? ca : await renderCard({ ...base, table: b });
    const one = await newPdf();
    await addSheet(one, [ca, cb]);
    files[sheetFileName([a, b])] = new Uint8Array(one.output("arraybuffer"));
    if (i > 0) all.addPage("letter", "landscape");
    await addSheet(all, [ca, cb]);
    onProgress?.(i + 1, sheets.length);
  }
  files[`QR-Todas-las-mesas-1-a-${tables}.pdf`] = new Uint8Array(all.output("arraybuffer"));
  return new Blob([zipSync(files, { level: 0 })], { type: "application/zip" });
}

export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
