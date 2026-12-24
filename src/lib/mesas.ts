/**
 * Mesero (Fase 2): tables, table accounts (cuentas de mesa), rounds and split bills.
 * Pure rules shared by the server, the panel and the tests.
 */

/** A zone of the dining room with a range of table numbers, e.g. Salón 1–12, Terraza 20–26. */
export type TableZone = { name: string; from: number; to: number };
export const DEFAULT_ZONES: TableZone[] = [{ name: "Salón", from: 1, to: 10 }];
export const MAX_TABLE = 99;
export const MAX_ZONES = 6;

/** Error message for the zones the admin typed, or null when they are valid. */
export function zonesError(zones: TableZone[]): string | null {
  if (!zones.length) return "Agrega al menos una zona con sus mesas";
  if (zones.length > MAX_ZONES) return `Máximo ${MAX_ZONES} zonas`;
  const names = new Set<string>();
  for (const z of zones) {
    const name = z.name.trim();
    if (!name) return "Escribe el nombre de cada zona";
    if (name.length > 20) return "El nombre de la zona admite hasta 20 caracteres";
    if (names.has(name.toLowerCase())) return `La zona «${name}» está repetida`;
    names.add(name.toLowerCase());
    if (!Number.isInteger(z.from) || !Number.isInteger(z.to) || z.from < 1 || z.to > MAX_TABLE) return `Las mesas van de 1 a ${MAX_TABLE}`;
    if (z.from > z.to) return `En «${name}» la primera mesa debe ser menor o igual que la última`;
  }
  const sorted = [...zones].sort((a, b) => a.from - b.from);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]!.from <= sorted[i - 1]!.to) return `Las zonas «${sorted[i - 1]!.name.trim()}» y «${sorted[i]!.name.trim()}» comparten números de mesa`;
  }
  return null;
}

/** Every table in zone order: { n: "5", zone: "Salón" }. */
export function tableList(zones: TableZone[]): { n: string; zone: string }[] {
  return zones.flatMap((z) => Array.from({ length: Math.max(0, z.to - z.from + 1) }, (_, k) => ({ n: String(z.from + k), zone: z.name.trim() })));
}
export const isTable = (zones: TableZone[], n: string) => /^\d{1,2}$/.test(n) && tableList(zones).some((t) => t.n === String(Number(n)));
export const zoneOf = (zones: TableZone[], n: string) => tableList(zones).find((t) => t.n === n)?.zone ?? "";

/* ---------------- table accounts ---------------- */
export type TabStatus = "open" | "bill" | "closed" | "cancelled" | "merged";
/** How a table looks on the waiter's map. */
export type TableState = "free" | "open" | "bill" | "ready";
export const TABLE_STATE_LABEL: Record<TableState, string> = { free: "Libre", open: "Ocupada", bill: "Pidió la cuenta", ready: "Plato listo" };

type RoundLike = { status: "pending" | "confirmed" | "cancelled"; kitchen: "none" | "pending" | "preparing" | "done"; servedAt: string | null };
/** A round finished in the kitchen that the waiter hasn't taken to the table yet. */
export const roundReady = (r: RoundLike) => r.status !== "cancelled" && r.kitchen === "done" && !r.servedAt;
export function tableState(tab: { status: TabStatus; rounds: RoundLike[] } | null | undefined): TableState {
  if (!tab || (tab.status !== "open" && tab.status !== "bill")) return "free";
  if (tab.rounds.some(roundReady)) return "ready";
  return tab.status === "bill" ? "bill" : "open";
}

/** Value of the rounds that count (cancelled rounds don't). */
export const tabSubtotal = (rounds: { status: string; subtotal: number }[]) => rounds.filter((r) => r.status !== "cancelled").reduce((s, r) => s + r.subtotal, 0);
/** What is still to be paid: subtotal minus the parts already charged (voided parts don't count). */
export const tabRemaining = (subtotal: number, receipts: { subtotal: number; voided: boolean }[]) =>
  Math.max(0, subtotal - receipts.filter((r) => !r.voided).reduce((s, r) => s + r.subtotal, 0));
export const nextRound = (rounds: { round: number | null }[]) => rounds.reduce((m, r) => Math.max(m, r.round ?? 0), 0) + 1;

/** Equal parts rounded to $100; the last part absorbs the difference so the parts add up exactly. */
export function splitEqual(amount: number, parts: number): number[] {
  if (!Number.isInteger(amount) || amount <= 0 || !Number.isInteger(parts) || parts < 1) return [];
  const n = Math.min(parts, 20);
  const base = Math.floor(amount / n / 100) * 100;
  if (base <= 0) return [amount];
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? amount - base * (n - 1) : base));
}

/* ---------------- split by dishes ---------------- */
/** Dishes chosen for one part of the bill: order_items id and how many units. */
export type PartItem = { id: string; qty: number };
export type TabItem = { id: string; name: string; qty: number; unit: number };

/** Units of each dish already paid by the active (not voided) parts. */
export function paidUnits(receipts: { voided: boolean; items: PartItem[] | null }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of receipts) if (!r.voided) for (const i of r.items ?? []) m.set(i.id, (m.get(i.id) ?? 0) + i.qty);
  return m;
}
/** Error for a selection of dishes, or null. A dish can't be paid twice. */
export function selectionError(items: TabItem[], paid: Map<string, number>, sel: PartItem[]): string | null {
  if (!sel.length) return "Elige al menos un plato";
  const byId = new Map(items.map((i) => [i.id, i]));
  const seen = new Set<string>();
  for (const s of sel) {
    const it = byId.get(s.id);
    if (!it) return "Ese plato ya no está en la cuenta";
    if (seen.has(s.id)) return "Plato repetido en la selección";
    seen.add(s.id);
    if (!Number.isInteger(s.qty) || s.qty < 1) return "Cantidad no válida";
    if (s.qty > it.qty - (paid.get(s.id) ?? 0)) return `${it.name}: ya se pagó o no hay tantas unidades`;
  }
  return null;
}
export const selectionSubtotal = (items: TabItem[], sel: PartItem[]) => {
  const byId = new Map(items.map((i) => [i.id, i]));
  return sel.reduce((s, x) => s + (byId.get(x.id)?.unit ?? 0) * x.qty, 0);
};

/** Browser cookie with the branch chosen in the panel. */
export const SCOPE_COOKIE = 'my_sede';
