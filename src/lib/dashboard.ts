import { HUES, type Hue } from "./hues";
import { sizeGroup, type MenuItem, type Picked } from "@/lib/menu";
import { dayIn, zoneParts, zoneTime } from "./zone";

export type Delivery = "mesa" | "domicilio" | "recoger";
export type OrderStatus = "pending" | "confirmed" | "cancelled";

export type DashboardOrderItem = {
  id: string;
  itemId: string;
  categoryId: string;
  name: string;
  unitBasePrice: number;
  unitCost: number | null;
  quantity: number;
  unitAddonsTotal: number;
  lineTotal: number;
  options: Picked[];
  note: string;
};

export type DashboardOrder = {
  id: string;
  customerName: string;
  customerPhone: string;
  delivery: Delivery;
  tableNumber: string;
  address: string;
  /** Payment chosen in the cart; waiter rounds show "Mesa (cobro en caja)". */
  payment: string;
  cashWith: string;
  notes: string;
  status: OrderStatus;
  total: number;
  /** Voluntary tip, apart from the sale. */
  tip?: number;
  code?: string;
  delivered?: boolean;
  /** Has a receipt that is still valid: it cannot be cancelled until that one is voided in Caja. */
  paid?: boolean;
  createdAt: string;
  confirmedAt: string | null;
  /** Sample order created from the Super Admin tab. */
  demo?: boolean;
  items: DashboardOrderItem[];
};

export type DashboardDish = {
  id: string;
  categoryId: string;
  name: string;
  price: number;
  cost?: number | undefined;
  img?: string | undefined;
};

/** Admin dishes as dashboard dishes: each size counts as its own dish. */
export function dashboardDishes(items: (MenuItem & { categoryId: string; cost?: number | undefined })[]): DashboardDish[] {
  return items.flatMap((i): DashboardDish[] => {
    const s = sizeGroup(i);
    return s ? s.choices.map((c) => ({ id: `${i.id}@${c.id}`, categoryId: i.categoryId, name: `${i.name} · ${c.name}`, price: c.price, cost: c.cost, img: i.img }))
      : [{ id: i.id, categoryId: i.categoryId, name: i.name, price: i.price, cost: i.cost, img: i.img }];
  });
}

export type ItemStat = {
  id: string;
  categoryId: string;
  name: string;
  price: number;
  img?: string | undefined;
  units: number;
  sales: number;
  margin: number;
  baseMargin: number;
  knownUnits: number;
  cost: number | null;
};

export type AmountCount = { count: number; amount: number };
export type DailyStat = AmountCount & { day: string };
export type HourStat = AmountCount & { hour: number };
export type ExtraStat = { name: string; units: number; amount: number };

export type DashboardStats = {
  sales: number;
  orders: number;
  ticket: number;
  margin: number;
  knownUnits: number;
  totalUnits: number;
  pending: number;
  confirmed: number;
  cancelled: number;
  items: ItemStat[];
  top: ItemStat[];
  bottom: ItemStat[];
  daily: DailyStat[];
  delivery: Record<Delivery, AmountCount>;
  payment: Record<string, AmountCount>;
  hourly: HourStat[];
  /** What people choose (free options) and the extras they pay for. */
  choices: ExtraStat[];
  extras: ExtraStat[];
  recent: DashboardOrder[];
};

const emptyAmount = (): AmountCount => ({ count: 0, amount: 0 });

export function shiftDay(day: string, amount: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
}

export type Period = "today" | "week" | "month" | "custom";

/** Inclusive start and exclusive end of a period, in the restaurant's time zone. */
export function periodRange(period: Period, today = dayIn(), customFrom = today, customTo = today) {
  let from = today;
  if (period === "week") {
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    from = shiftDay(today, weekday === 0 ? -6 : 1 - weekday);
  } else if (period === "month") from = `${today.slice(0, 8)}01`;
  else if (period === "custom") from = customFrom;
  const last = period === "custom" ? customTo : today;
  return {
    from: zoneTime(from).toISOString(),
    to: zoneTime(shiftDay(last, 1)).toISOString(),
    fromDay: from,
    toDay: last,
  };
}

function addAmount(target: AmountCount, amount: number) {
  target.count += 1;
  target.amount += amount;
}

function extra(map: Map<string, ExtraStat>, name: string, qty: number, amount = 0) {
  const current = map.get(name) ?? { name, units: 0, amount: 0 };
  current.units += qty;
  current.amount += amount;
  map.set(name, current);
}

/** Orders that count as sales: everything sent, except what was cancelled. */
export const counted = (orders: DashboardOrder[]) => orders.filter((o) => o.status !== "cancelled");

/** Aggregates the orders of a period. Cancelled ones are only counted apart and listed in «recent»; they never add to sales. */
export function summarizeOrders(all: DashboardOrder[], dishes: DashboardDish[]): DashboardStats {
  const orders = counted(all);
  const dishMap = new Map(dishes.map((d) => [d.id, d]));
  const items = new Map<string, ItemStat>();
  for (const d of dishes) items.set(d.id, {
    id: d.id, categoryId: d.categoryId, name: d.name, price: d.price, img: d.img,
    units: 0, sales: 0, margin: 0, baseMargin: 0, knownUnits: 0, cost: d.cost ?? null,
  });
  const daily = new Map<string, DailyStat>();
  const hourly = Array.from({ length: 24 }, (_, hour): HourStat => ({ hour, ...emptyAmount() }));
  const delivery: Record<Delivery, AmountCount> = { mesa: emptyAmount(), domicilio: emptyAmount(), recoger: emptyAmount() };
  const payment: Record<string, AmountCount> = {};
  const choices = new Map<string, ExtraStat>();
  const extras = new Map<string, ExtraStat>();
  let sales = 0, margin = 0, knownUnits = 0, totalUnits = 0;

  for (const order of orders) {
    sales += order.total;
    const stamp = zoneParts(order.createdAt);
    const day = daily.get(stamp.day) ?? { day: stamp.day, ...emptyAmount() };
    addAmount(day, order.total);
    daily.set(stamp.day, day);
    addAmount(hourly[stamp.hour]!, order.total);
    addAmount(delivery[order.delivery], order.total);
    addAmount(payment[order.payment] ??= emptyAmount(), order.total);

    for (const line of order.items) {
      const dish = dishMap.get(line.itemId);
      const stat = items.get(line.itemId) ?? {
        id: line.itemId, categoryId: line.categoryId, name: line.name, price: line.unitBasePrice,
        units: 0, sales: 0, margin: 0, baseMargin: 0, knownUnits: 0, cost: line.unitCost,
      };
      const qty = line.quantity;
      stat.units += qty;
      stat.sales += line.lineTotal;
      totalUnits += qty;
      const unitSale = line.unitBasePrice + line.unitAddonsTotal;
      const cost = dish?.cost ?? stat.cost ?? line.unitCost;
      // A dish without a cost in the menu can still be classified with the cost recorded on its sales.
      if (stat.cost == null && line.unitCost != null) stat.cost = line.unitCost;
      if (cost !== null && cost !== undefined) {
        stat.margin += (unitSale - cost) * qty;
        stat.baseMargin += (line.unitBasePrice - cost) * qty;
        stat.knownUnits += qty;
        margin += (unitSale - cost) * qty;
        knownUnits += qty;
      }
      items.set(line.itemId, stat);
      for (const o of line.options) if (!o.size) extra(o.price ? extras : choices, o.price ? o.name : `${o.group}: ${o.name}`, qty, o.price * qty);
    }
  }

  const allItems = [...items.values()];
  const sold = allItems.filter((i) => i.units > 0);
  const bySales = (a: ItemStat, b: ItemStat) => b.units - a.units || b.sales - a.sales || a.name.localeCompare(b.name, "es");
  const top = [...sold].sort(bySales).slice(0, 5);
  const bottom = orders.length ? [...allItems].sort((a, b) => a.units - b.units || a.sales - b.sales || a.name.localeCompare(b.name, "es")).slice(0, 5) : [];
  const sortExtras = (m: Map<string, ExtraStat>) => [...m.values()].sort((a, b) => b.units - a.units || b.amount - a.amount).slice(0, 6);

  return {
    sales,
    orders: orders.length,
    ticket: orders.length ? Math.round(sales / orders.length) : 0,
    margin,
    knownUnits,
    totalUnits,
    pending: orders.filter((o) => o.status === "pending").length,
    confirmed: orders.filter((o) => o.status === "confirmed").length,
    cancelled: all.length - orders.length,
    items: allItems,
    top,
    bottom,
    daily: [...daily.values()].sort((a, b) => a.day.localeCompare(b.day)),
    delivery,
    payment,
    hourly,
    choices: sortExtras(choices),
    extras: sortExtras(extras),
    recent: [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10),
  };
}

/** Where the sales figure comes from: dishes at their price, extras, and apart the tips and what was cancelled. */
export function saleParts(orders: DashboardOrder[]) {
  const p = { units: 0, dishes: 0, extras: 0, total: 0, tips: 0, cancelled: 0, cancelledAmount: 0 };
  for (const o of orders) {
    if (o.status === "cancelled") { p.cancelled += 1; p.cancelledAmount += o.total; continue; }
    p.total += o.total; p.tips += o.tip ?? 0;
    for (const l of o.items) { p.units += l.quantity; p.extras += l.unitAddonsTotal * l.quantity; }
  }
  p.dishes = p.total - p.extras;
  return p;
}

/** Dishes sold in each hour of the day. */
export function unitsByHour(orders: DashboardOrder[]): number[] {
  const h = Array<number>(24).fill(0);
  for (const o of counted(orders)) { const k = zoneParts(o.createdAt).hour; for (const l of o.items) h[k] = h[k]! + l.quantity; }
  return h;
}

/** The whole account of one dish: how many, at what price, where, when and in which orders. */
export function dishDetail(orders: DashboardOrder[], itemId: string) {
  const d = { units: 0, base: 0, extras: 0, prices: [] as number[], where: { mesa: 0, domicilio: 0, recoger: 0 } as Record<Delivery, number>, hours: Array<number>(24).fill(0), last: [] as { id: string; code: string; at: string; units: number; amount: number }[] };
  for (const o of counted(orders)) {
    const lines = o.items.filter((l) => l.itemId === itemId);
    if (!lines.length) continue;
    const units = lines.reduce((a, l) => a + l.quantity, 0), hour = zoneParts(o.createdAt).hour;
    for (const l of lines) { d.base += l.unitBasePrice * l.quantity; d.extras += l.unitAddonsTotal * l.quantity; if (!d.prices.includes(l.unitBasePrice)) d.prices.push(l.unitBasePrice); }
    d.units += units; d.where[o.delivery] += units; d.hours[hour] = d.hours[hour]! + units;
    d.last.push({ id: o.id, code: o.code || o.customerName, at: o.createdAt, units, amount: lines.reduce((a, l) => a + l.lineTotal, 0) });
  }
  d.last.sort((a, b) => b.at.localeCompare(a.at)); d.last.splice(3);
  return d;
}

/** Same days one week or one month earlier, to compare. A range chosen by hand has nothing to compare with. */
export function previousRange(period: Period, today = dayIn()): { from: string; to: string } | null {
  if (period === "custom") return null;
  const now = periodRange(period, today);
  if (period !== "month") return { from: zoneTime(shiftDay(now.fromDay, -7)).toISOString(), to: zoneTime(shiftDay(now.toDay, -6)).toISOString() };
  const first = `${shiftDay(now.fromDay, -1).slice(0, 8)}01`, days = Number(today.slice(8)), end = shiftDay(first, days);
  return { from: zoneTime(first).toISOString(), to: zoneTime(end < now.fromDay ? end : now.fromDay).toISOString() };
}

/** Colours of the charts in their fixed order. Each dish keeps its own while the panel is open; from the seventh on, neutral. */
export const CHART: readonly Hue[] = HUES;
export const NEUTRAL: Hue = "gray";
export function keepColors(prev: ReadonlyMap<string, Hue>, ids: string[]): Map<string, Hue> {
  const m = new Map(prev);
  for (const id of ids) { if (m.has(id)) continue; const free = CHART.find((c) => ![...m.values()].includes(c)); if (!free) break; m.set(id, free); }
  return m;
}

export type Quadrant = "star" | "horse" | "puzzle" | "dog";
export type EngineeringItem = ItemStat & {
  popularity: number;
  unitMargin: number;
  quadrant: Quadrant;
};
export type EngineeringResult = {
  items: EngineeringItem[];
  withoutCost: ItemStat[];
  popularityThreshold: number;
  marginThreshold: number;
  categoryUnits: number;
  knownUnits: number;
};

/** Kasavana–Smith: 70% of equal-share popularity and sales-weighted average base margin. */
export function menuEngineering(stats: ItemStat[], categoryId: string): EngineeringResult {
  const category = stats.filter((i) => i.categoryId === categoryId);
  const categoryUnits = category.reduce((sum, i) => sum + i.units, 0);
  const withCost = category.filter((i) => i.cost !== null);
  const withoutCost = category.filter((i) => i.cost === null);
  const knownUnits = withCost.reduce((sum, i) => sum + i.knownUnits, 0);
  const marginThreshold = knownUnits ? withCost.reduce((sum, i) => sum + i.baseMargin, 0) / knownUnits : 0;
  const popularityThreshold = category.length ? 70 / category.length : 0;
  if (!categoryUnits || !withCost.length) return { items: [], withoutCost, popularityThreshold, marginThreshold, categoryUnits, knownUnits };

  const items = withCost.map((i): EngineeringItem => {
    const unitMargin = i.price - i.cost!;
    const popularity = (i.units / categoryUnits) * 100;
    const highMargin = unitMargin >= marginThreshold;
    const highPopularity = popularity >= popularityThreshold;
    const quadrant: Quadrant = highMargin && highPopularity ? "star" : !highMargin && highPopularity ? "horse" : highMargin ? "puzzle" : "dog";
    return { ...i, unitMargin, popularity, quadrant };
  });
  return { items, withoutCost, popularityThreshold, marginThreshold, categoryUnits, knownUnits };
}

export const DELIVERY_LABEL: Record<Delivery, string> = { mesa: "Mesa", domicilio: "Domicilio", recoger: "Recoger" };
export const STATUS_LABEL: Record<OrderStatus, string> = { pending: "Pendiente", confirmed: "Confirmado", cancelled: "Cancelado" };
export const QUADRANT_LABEL: Record<Quadrant, string> = { star: "Estrellas", horse: "Caballos de batalla", puzzle: "Rompecabezas", dog: "Perros" };
export const QUADRANT_ADVICE: Record<Quadrant, string> = {
  star: "Alta popularidad y margen: protege su calidad y visibilidad.",
  horse: "Se venden mucho, con margen bajo: revisa precio, porción o costos.",
  puzzle: "Buen margen y pocas ventas: mejora su foto, descripción o promoción.",
  dog: "Baja popularidad y margen: reformula o evalúa retirarlos.",
};
