import { describe, expect, it } from "vitest";
import {
  DEFAULT_ZONES, isTable, nextRound, paidUnits, roundReady, selectionError, selectionSubtotal, splitEqual, tableList, tableState,
  tabRemaining, tabSubtotal, zoneOf, zonesError,
} from "@/lib/mesas";
import { DEFAULT_POS } from "@/lib/pos";
import { layout, precuentaTicket, tabReceiptTicket, comandaTicket, toEscPos, toHtml } from "@/lib/tickets";
import type { PosOrder } from "@/lib/pos.server";
import type { PosTab, TabReceipt } from "@/lib/mesas.server";

describe("table zones", () => {
  it("builds the map from zones", () => {
    const zones = [{ name: "Salón", from: 1, to: 3 }, { name: "Terraza", from: 20, to: 21 }];
    expect(zonesError(zones)).toBeNull();
    expect(tableList(zones).map((t) => t.n)).toEqual(["1", "2", "3", "20", "21"]);
    expect(zoneOf(zones, "20")).toBe("Terraza");
    expect(isTable(zones, "2")).toBe(true);
    expect(isTable(zones, "05")).toBe(false);
    expect(isTable(zones, "4")).toBe(false);
    expect(isTable(zones, "x")).toBe(false);
    expect(zonesError(DEFAULT_ZONES)).toBeNull();
    expect(DEFAULT_POS.tableZones).toEqual(DEFAULT_ZONES);
  });
  it("rejects overlapping, empty or out-of-range zones", () => {
    expect(zonesError([])).toMatch(/al menos una zona/);
    expect(zonesError([{ name: "", from: 1, to: 2 }])).toMatch(/nombre/);
    expect(zonesError([{ name: "Salón", from: 5, to: 2 }])).toMatch(/menor o igual/);
    expect(zonesError([{ name: "Salón", from: 1, to: 100 }])).toMatch(/1 a 99/);
    expect(zonesError([{ name: "Salón", from: 1, to: 10 }, { name: "Terraza", from: 10, to: 12 }])).toMatch(/comparten/);
    expect(zonesError([{ name: "Salón", from: 1, to: 2 }, { name: "salón", from: 3, to: 4 }])).toMatch(/repetida/);
  });
});

const round = (p: Partial<PosOrder>): PosOrder => ({
  id: "o1", code: "MY-0001", createdAt: "2026-12-21T17:30:00.000Z", receivedAt: "2026-12-21T17:30:00.000Z", status: "confirmed", cancelReason: "",
  customerName: "Mesa 5", phone: "", delivery: "mesa", table: "5", address: "", payment: "Efectivo", cashWith: "", notes: "",
  subtotal: 0, tip: 0, tipPercent: null, tipBy: "none", kitchen: "pending", kitchenSentAt: "2026-12-21T17:30:00.000Z", kitchenStartedAt: null, kitchenDoneAt: null,
  courierId: null, courier: "", dispatchedAt: null, deliveredAt: null, receipt: null, items: [],
  tabId: "t1", round: 1, source: "mesero", waiterId: "w1", waiter: "pedro", servedAt: null, comandaPrinted: false, collected: null, online: null, ...p,
});
const r1 = round({ id: "o1", round: 1, subtotal: 70000, kitchen: "done", items: [
  { id: "a", name: "Costeño · Grande", qty: 1, unit: 48000, total: 48000, options: [], note: "" },
  { id: "b", name: "Limonada cerezada", qty: 2, unit: 11000, total: 22000, options: [], note: "" },
] });
const r2 = round({ id: "o2", round: 2, subtotal: 22000, items: [{ id: "c", name: "Ejecutivo de la Casa", qty: 1, unit: 22000, total: 22000, options: [{ g: "a", id: "c", group: "Arroz", name: "Costeño", price: 0 }, { g: "b", id: "s", group: "Acompañante", name: "Pollo Mielmostaza", price: 0 }], note: "" }] });
const r3 = round({ id: "o3", round: 3, subtotal: 9000, status: "cancelled", items: [{ id: "d", name: "Gaseosa", qty: 1, unit: 9000, total: 9000, options: [], note: "" }] });

describe("table accounts", () => {
  it("map state follows the account", () => {
    expect(tableState(null)).toBe("free");
    expect(tableState({ status: "closed", rounds: [] })).toBe("free");
    expect(tableState({ status: "open", rounds: [r2] })).toBe("open");
    expect(tableState({ status: "bill", rounds: [r2] })).toBe("bill");
    expect(tableState({ status: "bill", rounds: [r1, r2] })).toBe("ready");
    expect(roundReady(r1)).toBe(true);
    expect(roundReady({ ...r1, servedAt: "2026-12-21T17:50:00.000Z" })).toBe(false);
    expect(roundReady({ ...r1, status: "cancelled" })).toBe(false);
  });
  it("cancelled rounds don't count and rounds are numbered", () => {
    expect(tabSubtotal([r1, r2, r3])).toBe(92000);
    expect(nextRound([r1, r2, r3])).toBe(4);
    expect(nextRound([])).toBe(1);
  });
  it("what is left to pay ignores voided parts", () => {
    expect(tabRemaining(92000, [])).toBe(92000);
    expect(tabRemaining(92000, [{ subtotal: 46000, voided: false }, { subtotal: 46000, voided: true }])).toBe(46000);
    expect(tabRemaining(92000, [{ subtotal: 92000, voided: false }])).toBe(0);
  });
  it("equal parts add up exactly", () => {
    expect(splitEqual(92000, 2)).toEqual([46000, 46000]);
    const three = splitEqual(92000, 3);
    expect(three).toEqual([30600, 30600, 30800]);
    expect(three.reduce((s, x) => s + x, 0)).toBe(92000);
    expect(splitEqual(150, 3)).toEqual([150]);
    expect(splitEqual(0, 2)).toEqual([]);
  });
  it("split by dishes: no dish is paid twice", () => {
    const items = [r1, r2].flatMap((r) => r.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, unit: i.unit })));
    const paid = paidUnits([{ voided: false, items: [{ id: "b", qty: 1 }] }, { voided: true, items: [{ id: "a", qty: 1 }] }]);
    expect(paid.get("b")).toBe(1);
    expect(paid.has("a")).toBe(false);
    expect(selectionError(items, paid, [{ id: "a", qty: 1 }, { id: "b", qty: 1 }])).toBeNull();
    expect(selectionSubtotal(items, [{ id: "a", qty: 1 }, { id: "b", qty: 1 }])).toBe(59000);
    expect(selectionError(items, paid, [{ id: "b", qty: 2 }])).toMatch(/ya se pagó/);
    expect(selectionError(items, paid, [])).toMatch(/al menos un plato/);
    expect(selectionError(items, paid, [{ id: "zz", qty: 1 }])).toMatch(/ya no está/);
    expect(selectionError(items, paid, [{ id: "a", qty: 1 }, { id: "a", qty: 1 }])).toMatch(/repetido/);
  });
});

describe("table tickets", () => {
  const receipt: TabReceipt = { id: "r1", prefix: "MY", number: 200, subtotal: 46000, tip: 4600, total: 50600, createdAt: "2026-12-21T18:00:00.000Z", cashier: "caja", voided: false,
    payments: [{ id: "p1", method: "efectivo", amount: 50600, reference: "", cashReceived: 60000, byCourier: false, settled: false }], items: null, einvoice: null };
  const tab: PosTab = { id: "t1", table: "5", zone: "Salón", status: "bill", openedAt: "2026-12-21T17:20:00.000Z", billAt: null, closedAt: null, waiterId: "w1", waiter: "pedro", guests: 2, extras: [],
    rounds: [r1, r2, r3], subtotal: 92000, paid: 46000, remaining: 46000, receipts: [receipt], clientTip: 0 };
  it("comanda of a round shows the table, round and waiter", () => {
    const text = layout(comandaTicket(r2), 48).map((l) => l.text).join("\n");
    expect(text).toContain("MESA 5");
    expect(text).toContain("RONDA 2 · pedro");
    expect(text).not.toContain("$");
  });
  it("precuenta lists the table without cancelled rounds and is not a receipt", () => {
    const text = layout(precuentaTicket(tab, DEFAULT_POS, [10]), 48).map((l) => l.text).join("\n");
    expect(text).toContain("PRECUENTA");
    expect(text).toMatch(/2 x Limonada cerezada\s+\$22\.000/);
    expect(text).not.toContain("Gaseosa");
    expect(text).toMatch(/SALDO\s+\$46\.000/);
    expect(text).toContain("no es un comprobante de pago");
  });
  it("comprobante of one part says it is a split bill and what is still owed", () => {
    const text = layout(tabReceiptTicket(tab, receipt, DEFAULT_POS), 48).map((l) => l.text).join("\n");
    expect(text).toContain("No. MY-000200");
    expect(text).toMatch(/Cuenta dividida\s+Parte 1/);
    expect(text).toMatch(/Saldo pendiente de la mesa\s+\$46\.000/);
    expect(text).toMatch(/Cambio\s+\$9\.400/);
    for (const w of [48, 32]) for (const l of layout(tabReceiptTicket(tab, receipt, DEFAULT_POS), w)) expect(l.text.length).toBeLessThanOrEqual(l.big ? w / 2 : w);
  });
});

describe("logo on receipts only", () => {
  const raster = { bytesPerRow: 2, height: 2, data: Uint8Array.from([0xff, 0x00, 0x0f, 0xf0]) };
  const opts = { width: 48, codePage: "pc850" as const, cut: true, drawer: false, logo: raster };
  const hasRaster = (b: Uint8Array) => [...b].some((v, i) => v === 0x1d && b[i + 1] === 0x76 && b[i + 2] === 0x30);
  it("receipts carry the logo, comandas and precuentas don't", () => {
    const tab: PosTab = { id: "t1", table: "5", zone: "Salón", status: "bill", openedAt: "2026-12-21T17:20:00.000Z", billAt: null, closedAt: null, waiterId: null, waiter: "", guests: 2, extras: [],
      rounds: [r2], subtotal: 22000, paid: 0, remaining: 22000, receipts: [], clientTip: 0 };
    const rec: TabReceipt = { id: "x", prefix: "MY", number: 1, subtotal: 22000, tip: 0, total: 22000, createdAt: "2026-12-21T18:00:00.000Z", cashier: "", voided: false, payments: [], items: null, einvoice: null };
    expect(tabReceiptTicket({ ...tab, receipts: [rec] }, rec, DEFAULT_POS).logo).toBe(true);
    expect(comandaTicket(r2).logo).toBeFalsy();
    expect(precuentaTicket(tab, DEFAULT_POS).logo).toBeFalsy();
    const bytes = toEscPos(tabReceiptTicket({ ...tab, receipts: [rec] }, rec, DEFAULT_POS), opts);
    expect(hasRaster(bytes)).toBe(true);
    expect(hasRaster(toEscPos(comandaTicket(r2), opts))).toBe(false);
    expect(toHtml([tabReceiptTicket({ ...tab, receipts: [rec] }, rec, DEFAULT_POS)], 48, "/logo.png")).toContain('<img class="lg" src="/logo.png"');
    expect(toHtml([comandaTicket(r2)], 48, "/logo.png")).not.toContain("<img");
  });
});
