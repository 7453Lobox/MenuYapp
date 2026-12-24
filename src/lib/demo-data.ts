import { basePrice, extraGroups, sizeGroup, type Category, type MenuItem, type Picked } from "./menu";
import { extrasTotal, lineName } from "./order";
import { country, CURRENCIES } from "./country";
import { isDrinks } from "./drinks";
import { local } from "./money";
import { dayIn, zoneTime } from "./zone";
import { shiftDay } from "./dashboard";

/**
 * Sample orders for showing the Dashboard before the restaurant has real sales.
 * Pure and seeded, so the same call always gives the same data (and can be tested).
 * They are saved with is_demo = 1 and can be removed without touching real orders.
 */
export type DemoLine = {
  itemId: string; categoryId: string; name: string; unitBasePrice: number; unitCost: number;
  quantity: number; unitAddonsTotal: number; lineTotal: number; options: Picked[];
};
export type DemoOrder = {
  createdAt: Date; status: "pending" | "confirmed" | "cancelled"; delivery: "mesa" | "domicilio" | "recoger";
  table: string; address: string; payment: string; cashWith: string;
  name: string; phone: string; total: number; lines: DemoLine[];
};

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** How often each dish is ordered (relative): fixed per dish, so some always sell more than others. */
const popular = (id: string) => 1 + (hash(id) % 100) / 12;
const HOUR_WEIGHT: Record<number, number> = { 10: 1, 11: 4, 12: 9, 13: 8, 14: 3, 15: 1, 16: 1, 17: 2, 18: 5, 19: 6 };
const NAMES = ["María", "Laura", "Andrés", "Carlos", "Valentina", "Daniela", "José", "Luis", "Camila", "Sofía", "Jorge", "Paola", "Kevin", "Natalia", "Juan", "Diana", "Miguel", "Andrea", "Sebastián", "Carolina"];
const SURNAMES = ["Pérez", "Gómez", "Rodríguez", "Martínez", "Herrera", "Castro", "Mendoza", "Rojas", "Díaz", "Barrios", "Torres", "Ospina"];

/** Ingredient cost as a share of the price, fixed per dish so the menu-engineering chart is stable. */
export const demoCost = (itemId: string, price: number) => Math.round((price * (0.34 + (hash(itemId) % 15) / 100)) / 10) * 10;

export function demoOrders(menu: Category[], opts: { days?: number; end?: Date; seed?: number } = {}): DemoOrder[] {
  const days = opts.days ?? 60;
  const end = opts.end ?? new Date();
  const rnd = mulberry32(opts.seed ?? 20261218);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]!;
  const weighted = (entries: [MenuItem & { cat: Category }, number][]) => {
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = rnd() * total;
    for (const [v, w] of entries) { r -= w; if (r <= 0) return v; }
    return entries[entries.length - 1]![0];
  };
  const available = menu.flatMap((cat) => cat.items.filter((i) => !i.soldOut).map((i) => ({ ...i, cat })));
  const dishes = available.filter((i) => !isDrinks(i.cat));
  const drinks = available.filter((i) => isDrinks(i.cat));
  if (!dishes.length && drinks.length) { dishes.push(...drinks); drinks.length = 0; }
  if (!dishes.length) return [];
  const weights = (list: typeof dishes) => list.map((d): [typeof d, number] => [d, popular(d.id)]);
  const dishW = weights(dishes), drinkW = weights(drinks);
  const pays = country(local().country).pay, note = CURRENCIES[local().currency].decimals ? 1000 : 10000;
  const hours = Object.entries(HOUR_WEIGHT).flatMap(([h, w]) => Array<number>(w).fill(Number(h)));

  const lastDay = dayIn(end);
  const out: DemoOrder[] = [];
  const addLine = (lines: DemoLine[], it: (typeof dishes)[number], qty: number) => {
    const options: Picked[] = [], s = sizeGroup(it);
    if (s) { const c = pick(s.choices); options.push({ g: s.id, id: c.id, group: s.name, name: c.name, price: c.price, size: true }); }
    for (const g of extraGroups(it)) {
      const n = Math.min(g.choices.length, Math.max(g.min, g.min === 0 && rnd() < 0.3 ? 1 : g.min));
      for (const c of [...g.choices].sort(() => rnd() - 0.5).slice(0, n)) options.push({ g: g.id, id: c.id, group: g.name, name: c.name, price: c.price });
    }
    const size = options.find((o) => o.size), id = size ? `${it.id}@${size.id}` : it.id, price = basePrice(it, options), add = extrasTotal(options);
    lines.push({ itemId: id, categoryId: it.cat.id, name: lineName({ name: it.name, options }), unitBasePrice: price, unitCost: demoCost(id, price), quantity: qty, unitAddonsTotal: add, lineTotal: (price + add) * qty, options: options.filter((o) => !o.size) });
  };
  for (let d = days - 1; d >= 0; d--) {
    const day = shiftDay(lastDay, -d);
    const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
    const base = dow === 5 ? 15 : dow === 6 ? 18 : dow === 0 ? 16 : dow === 1 ? 8 : 10;
    const growth = 1 + ((days - d) / days) * 0.25;
    const count = Math.max(3, Math.round(base * growth * (0.8 + rnd() * 0.4)));
    for (let n = 0; n < count; n++) {
      const hour = pick(hours);
      const minute = Math.floor(rnd() * 60);
      const createdAt = zoneTime(day, hour, minute);
      if (createdAt > end) continue;
      const lines: DemoLine[] = [];
      const dishCount = 1 + (rnd() < 0.45 ? 1 : 0) + (rnd() < 0.18 ? 1 : 0);
      for (let k = 0; k < dishCount; k++) {
        addLine(lines, weighted(dishW), rnd() < 0.15 ? 2 : 1);
      }
      const drinkCount = drinks.length ? (rnd() < 0.55 ? 1 : 0) + (rnd() < 0.12 ? 1 : 0) : 0;
      for (let k = 0; k < drinkCount; k++) {
        addLine(lines, weighted(drinkW), 1 + (rnd() < 0.15 ? 1 : 0));
      }
      const r = rnd();
      const delivery = r < 0.55 ? "domicilio" : r < 0.85 ? "mesa" : "recoger";
      const p = rnd();
      const payment = p < 0.35 ? "Efectivo" : pick(pays);
      const total = lines.reduce((s, l) => s + l.lineTotal, 0);
      const recent = end.getTime() - createdAt.getTime() < 3 * 3600_000;
      const status = recent && rnd() < 0.6 ? "pending" : rnd() < 0.07 ? "cancelled" : "confirmed";
      out.push({
        createdAt, status, delivery,
        table: delivery === "mesa" ? String(1 + Math.floor(rnd() * 12)) : "",
        address: delivery === "domicilio" ? `Dirección de ejemplo ${10 + Math.floor(rnd() * 80)}` : "",
        payment, cashWith: payment === "Efectivo" ? String(Math.ceil(total / note) * note) : "",
        name: `${pick(NAMES)} ${pick(SURNAMES)}`, phone: `300000${String(Math.floor(rnd() * 1e4)).padStart(4, "0")}`,
        total, lines,
      });
    }
  }
  return out;
}
