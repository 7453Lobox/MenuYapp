import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_BRAND, setCurrentBrand } from "@/lib/brand";
import { instagramQrSvg, layout, qrRaster, receiptTicket, comandaTicket, toEscPos } from "@/lib/tickets";
import { DEFAULT_POS } from "@/lib/pos";
import type { PosOrder, PosReceipt } from "@/lib/pos.server";

const order = { id: "o1", code: "MY-0142", createdAt: "2026-12-21T17:30:00.000Z", customerName: "Ana", delivery: "recoger", items: [], notes: "", address: "", phone: "", table: "" } as unknown as PosOrder;
const receipt = { id: "r1", prefix: "MY", number: 1, subtotal: 1000, tip: 0, total: 1000, createdAt: "2026-12-21T17:40:00.000Z", cashier: "", voided: false, payments: [], einvoice: null } as PosReceipt;
const qrs = (t: ReturnType<typeof receiptTicket>) => layout(t, 48).filter((l) => l.icon === "instagram");

const own = { ...DEFAULT_BRAND, instagram: "mirestaurante" };
describe("QR de Instagram en la factura", () => {
  beforeEach(() => setCurrentBrand(own));
  afterAll(() => setCurrentBrand(DEFAULT_BRAND));
  it("va al final del comprobante y no en la comanda", () => {
    expect(qrs(receiptTicket(order, receipt, DEFAULT_POS))).toMatchObject([{ qr: "https://www.instagram.com/mirestaurante/" }]);
    expect(qrs(comandaTicket(order))).toHaveLength(0);
  });
  it("no se imprime apagado ni sin Instagram", () => {
    setCurrentBrand({ ...own, igQr: false });
    expect(qrs(receiptTicket(order, receipt, DEFAULT_POS))).toHaveLength(0);
    setCurrentBrand({ ...DEFAULT_BRAND, instagram: "" });
    expect(qrs(receiptTicket(order, receipt, DEFAULT_POS))).toHaveLength(0);
  });
  it("cabe en papel de 58 y 80 mm y se envía como imagen", () => {
    const r = qrRaster("https://www.instagram.com/un.usuario.de.treinta.letras.x/");
    expect(r.bytesPerRow * 8).toBeLessThanOrEqual(384);
    expect(r.data).toHaveLength(r.bytesPerRow * r.height);
    const bytes = toEscPos(receiptTicket(order, receipt, DEFAULT_POS), { width: 48, codePage: "pc850", cut: true, drawer: false });
    const img = qrRaster("https://www.instagram.com/mirestaurante/");
    expect(Buffer.from(bytes).includes(Buffer.from([0x1d, 0x76, 0x30, 0, img.bytesPerRow, 0, img.height & 0xff, img.height >> 8]))).toBe(true);
    expect(instagramQrSvg("https://www.instagram.com/mirestaurante/")).toContain("<circle");
  });
});
