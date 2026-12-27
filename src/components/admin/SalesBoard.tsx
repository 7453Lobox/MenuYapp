import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { UtensilsCrossed } from "lucide-react";
import { CHART, counted, dishDetail, keepColors, NEUTRAL, saleParts, unitsByHour, type DashboardOrder, type DashboardStats, type ItemStat, type Period } from "@/lib/dashboard";
import { fmt, timeZone } from "@/lib/money";
import { payName } from "@/i18n/site";

const money = (n: number) => fmt(Math.round(n));
const hour = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
const time = (iso: string) => new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: timeZone() }).format(new Date(iso));
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const WORDS: Record<Period, { sold: string; than: string; was: string }> = {
  today: { sold: "Vendido hoy", than: "que hace 8 días a esta hora", was: "Hace 8 días" },
  week: { sold: "Vendido esta semana", than: "que la semana pasada a esta altura", was: "La semana pasada" },
  month: { sold: "Vendido este mes", than: "que el mes pasado a esta altura", was: "El mes pasado" },
  custom: { sold: "Vendido en estas fechas", than: "", was: "" },
};

/** Width in real pixels, so the letters of a chart are never shrunk on a phone. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(480);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, w] as const;
}
/** Colours stay with their dish while the panel is open, even if the order of the bars changes. */
function useColors(ids: string[]) {
  const kept = useRef<ReadonlyMap<string, string>>(new Map());
  kept.current = keepColors(kept.current, ids);
  return (id: string) => kept.current.get(id) ?? NEUTRAL;
}

function Card({ title, note, span, side, children, className = "" }: { title: string; note?: string; span: string; side?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`sb-card ${span} ${className}`}><header><div><h3>{title}</h3>{note && <p>{note}</p>}</div>{side}</header>{children}</section>;
}
function Ring({ part, color, size = 64, label }: { part: number; color: string; size?: number; label: string }) {
  const w = size > 80 ? 12 : 8, r = (size - w) / 2, len = 2 * Math.PI * r, p = Math.min(1, Math.max(0, part));
  return <svg className="sb-ring" width={size} height={size} role="img" aria-label={label}><circle cx={size / 2} cy={size / 2} r={r} strokeWidth={w} /><circle cx={size / 2} cy={size / 2} r={r} strokeWidth={w} stroke={color} strokeLinecap={p > 0 ? "round" : "butt"} strokeDasharray={`${len * p} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /><text x="50%" y="50%" dy=".36em" textAnchor="middle" fontSize={size > 80 ? 21 : 14}>{Math.round(p * 100)}%</text></svg>;
}
function Kpi({ label, value, children, ring }: { label: string; value: string; children: ReactNode; ring?: ReactNode }) {
  return <article className="sb-card sb-kpi"><div><small>{label}</small><strong>{value}</strong><p>{children}</p></div>{ring}</article>;
}
const Photo = ({ src }: { src?: string | undefined }) => (src ? <img src={src} alt="" loading="lazy" /> : <span className="sb-nophoto"><UtensilsCrossed size={18} /></span>);

/** One column per dish: it grows with every unit sold. Touching one shows where its numbers come from. */
function Columns({ dishes, color, on, pick }: { dishes: ItemStat[]; color: (id: string) => string; on: string; pick: (id: string) => void }) {
  const max = Math.max(1, ...dishes.map((d) => d.units));
  return <div className="sb-cols" role="group" aria-label="Platos vendidos">{dishes.map((d) => <button type="button" key={d.id} className={`sb-col ${on === d.id ? "on" : ""}`} aria-pressed={on === d.id} onClick={() => pick(d.id)} style={{ "--c": color(d.id) } as CSSProperties} aria-label={`${d.name}: ${many(d.units, "vendido", "vendidos")}, ${money(d.sales)}`}>
    <span className="sb-n" key={d.units}>{d.units}</span><span className="sb-m">{money(d.sales)}</span><i style={{ height: `${Math.max(3, (d.units / max) * 100) * 1.96}px` }} /><Photo src={d.img} /><b>{d.name}</b></button>)}</div>;
}

function Detail({ dish, orders, color, onEdit, onOrder }: { dish: ItemStat; orders: DashboardOrder[]; color: string; onEdit?: (() => void) | undefined; onOrder: (id: string) => void }) {
  const d = useMemo(() => dishDetail(orders, dish.id), [orders, dish.id]), known = dish.knownUnits === dish.units, cost = dish.sales - dish.margin;
  const used = d.hours.flatMap((n, h) => (n ? [h] : [])), first = used[0] ?? 0, hours = d.hours.map((n, h) => ({ n, h })).slice(first, (used.at(-1) ?? 0) + 1), max = Math.max(1, ...d.hours);
  const where = ([["mesa", "en mesa"], ["domicilio", "a domicilio"], ["recoger", "para recoger"]] as const).filter(([k]) => d.where[k]).map(([k, t]) => `${d.where[k]} ${t}`).join(", ");
  return <section className="sb-card sb-4 sb-detail" aria-live="polite">
    <div className="sb-dish"><Photo src={dish.img} /><div><h3>{dish.name}</h3><p>Toca otra barra para ver su cuenta</p></div></div>
    <dl><div><dt>{d.prices.length === 1 ? `${many(d.units, "vendido", "vendidos")} × ${money(d.prices[0]!)}` : `${many(d.units, "vendido", "vendidos")}, a ${d.prices.length} precios`}</dt><dd>{money(d.base)}</dd></div>
      {d.extras > 0 && <div><dt>Adiciones de este plato</dt><dd>+ {money(d.extras)}</dd></div>}
      {known && <div><dt>Costo: {d.units} × {money(cost / Math.max(1, dish.units))}</dt><dd>− {money(cost)}</dd></div>}
      <div className="tot"><dt>{known ? "Te deja" : "Vendido"}</dt><dd>{money(known ? dish.margin : dish.sales)}</dd></div></dl>
    {!known && <p className="sb-hint">Falta saber cuánto te cuesta prepararlo para decirte cuánto te deja. {onEdit && <button type="button" onClick={onEdit}>Agregar el costo</button>}</p>}
    <p><b>Dónde se pidió:</b> {where}</p>
    {hours.length > 1 && <><p><b>A qué hora</b></p><div className="sb-mini">{hours.map(({ n, h }) => <span key={h}><em>{n || ""}</em><i style={{ height: `${(n / max) * 36}px`, background: color }} />{hours.length > 9 && (h - first) % 2 ? "\u00a0" : hour(h)}</span>)}</div></>}
    <p><b>Últimos pedidos con este plato</b></p><ul className="sb-last">{d.last.map((o) => <li key={o.id}><button type="button" onClick={() => onOrder(o.id)}><span>{o.code.includes("-") ? `#${o.code}` : o.code}, {time(o.at)}, {o.units} und.</span><b>{money(o.amount)}</b></button></li>)}</ul>
  </section>;
}

const curve = (p: [number, number][]) => p.map((a, i) => { if (!i) return `M${a}`; const q = p[i - 1]!, m = (a[0] - q[0]) * 0.45; return `C${q[0] + m} ${q[1]} ${a[0] - m} ${a[1]} ${a[0]} ${a[1]}`; }).join("");
function Hours({ now, was, wasLabel, span }: { now: number[]; was: number[] | null; wasLabel: string; span: string }) {
  const [box, W] = useWidth(), [hover, setHover] = useState<number | null>(null);
  const used = now.map((n, h) => (n || was?.[h] ? h : -1)).filter((h) => h >= 0), from = Math.max(0, Math.min(used[0] ?? 11, 19) - (used.length < 2 ? 2 : 0)), to = Math.min(23, Math.max(used.at(-1) ?? 21, from + 4)), hs = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const H = 286, max = Math.max(4, ...now, ...(was ?? [])), step = Math.max(1, Math.ceil(max / 4)), top = step * 4, X = (h: number) => 30 + ((h - from) * (W - 58)) / Math.max(1, to - from), Y = (v: number) => 40 + (H - 66) * (1 - v / top);
  const pts = (a: number[]) => hs.map((h): [number, number] => [X(h), Y(a[h]!)]), a = pts(now), peak = hs.reduce((b, h) => (now[h]! > now[b]! ? h : b), hs[0]!), pin = hover ?? peak, every = Math.ceil((hs.length * 38) / (W - 58)) || 1;
  const px = Math.min(W - 62, Math.max(62, X(pin)));
  return <Card span={span} title="Platos por hora" {...(was ? { note: `La hora más fuerte: ${hour(peak)}` } : { note: "A qué horas se vende más" })} side={was && <div className="sb-key"><span><i style={{ background: CHART[0] }} />Ahora</span><span><i style={{ background: CHART[5] }} />{wasLabel}</span></div>}>
    <div ref={box}><svg className="sb-area" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Platos vendidos por hora. ${hs.filter((h) => now[h]).map((h) => `${hour(h)}: ${now[h]}`).join(", ")}`} onPointerLeave={() => setHover(null)}>
      <defs><linearGradient id="sb-g" x2="0" y2="1"><stop stopColor={CHART[0]} stopOpacity=".5" /><stop offset="1" stopColor={CHART[0]} stopOpacity=".03" /></linearGradient></defs>
      {[0, 1, 2, 3, 4].map((i) => <g key={i}><line className="grid" x1="30" x2={W - 28} y1={Y(i * step)} y2={Y(i * step)} /><text x="22" y={Y(i * step) + 4} textAnchor="end">{i * step}</text></g>)}
      <path d={`${curve(a)}L${X(to)} ${Y(0)}L${X(from)} ${Y(0)}Z`} fill="url(#sb-g)" />
      {was && <path d={curve(pts(was))} fill="none" stroke={CHART[5]} strokeWidth="2.5" strokeDasharray="6 5" />}<path d={curve(a)} fill="none" stroke={CHART[0]} strokeWidth="3" />
      <line x1={X(pin)} x2={X(pin)} y1={Y(now[pin]!)} y2={Y(0)} stroke={CHART[0]} strokeDasharray="3 4" /><circle cx={X(pin)} cy={Y(now[pin]!)} r="5.5" fill={CHART[0]} className="dot" />
      <rect className="pin" x={px - 60} y={Math.max(2, Y(now[pin]!) - 37)} width="120" height="25" rx="6" /><text className="pint" x={px} y={Math.max(2, Y(now[pin]!) - 37) + 17} textAnchor="middle">{hour(pin)}: {many(now[pin]!, "plato", "platos")}</text>
      {hs.map((h, i) => <g key={h}>{i % every === 0 && <text x={X(h)} y={H - 6} textAnchor="middle">{hour(h)}</text>}<rect x={X(h) - 18} y="0" width="36" height={H} fill="transparent" onPointerEnter={() => setHover(h)} onClick={() => setHover(h)} /></g>)}
    </svg></div></Card>;
}

function Table({ dishes, color, sales, onEditItem }: { dishes: ItemStat[]; color: (id: string) => string; sales: number; onEditItem: ((id: string) => void) | undefined }) {
  const [all, setAll] = useState(false), list = [...dishes].sort((a, b) => b.sales - a.sales), shown = all ? list : list.slice(0, 8), max = Math.max(1, ...list.map((d) => d.units)), sum = (f: (d: ItemStat) => number) => list.reduce((a, d) => a + f(d), 0);
  const known = (d: ItemStat) => d.knownUnits === d.units, allKnown = list.every(known);
  return <Card span="sb-12" title="Qué se vendió y cuánto dejó" note="La cuenta completa de cada plato, con sus adiciones">
    <div className="sb-scroll"><table className="sb-table"><thead><tr><th colSpan={2}>Plato</th><th className="w">Unidades</th><th className="opt">Precio</th><th>Venta</th><th className="opt">Costo</th><th>Te deja</th><th className="opt">Parte del total</th></tr></thead>
      <tbody>{shown.map((d) => <tr key={d.id}><td className="ph"><Photo src={d.img} /></td><td className="nm"><b>{d.name}</b></td><td className="w"><div className="sb-hb"><i style={{ width: `${Math.max(2, (d.units / max) * 100)}%`, "--c": color(d.id) } as CSSProperties} /><b>{d.units}</b></div></td><td className="opt">{money(d.price)}</td><td><b>{money(d.sales)}</b></td>
        <td className="opt">{known(d) ? money(d.sales - d.margin) : "Sin costo"}</td><td className="up">{known(d) ? money(d.margin) : onEditItem ? <button type="button" onClick={() => onEditItem(d.id)}>Agregar costo</button> : "—"}</td><td className="opt">{sales ? Math.round((d.sales / sales) * 100) : 0} %</td></tr>)}</tbody>
      <tfoot><tr><td className="ph" /><td className="nm">Total</td><td className="w">{many(sum((d) => d.units), "plato", "platos")}</td><td className="opt" /><td>{money(sum((d) => d.sales))}</td><td className="opt">{allKnown ? money(sum((d) => d.sales - d.margin)) : ""}</td><td>{allKnown ? money(sum((d) => d.margin)) : ""}</td><td className="opt">100 %</td></tr></tfoot></table></div>
    {list.length > 8 && <button type="button" className="sb-more" onClick={() => setAll(!all)}>{all ? "Ver solo los 8 primeros" : `Ver los ${list.length} platos`}</button>}</Card>;
}

/** The sales screen: what is being sold, dish by dish, and where every figure comes from. */
export function SalesBoard({ orders, before, cut, stats, period, onEditItem, onOrder }: {
  orders: DashboardOrder[]; /** Same period, one week or month earlier. */ before: DashboardOrder[] | null; /** Up to where «before» is comparable with now. */ cut: number; stats: DashboardStats; period: Period; onEditItem: ((id: string) => void) | undefined; onOrder: (id: string) => void;
}) {
  const w = WORDS[period], sold = useMemo(() => stats.items.filter((i) => i.units > 0).sort((a, b) => b.units - a.units || b.sales - a.sales || a.name.localeCompare(b.name, "es")), [stats]);
  const color = useColors(sold.map((d) => d.id)), [picked, pick] = useState(""), dish = sold.find((d) => d.id === picked) ?? sold[0];
  const parts = useMemo(() => saleParts(orders), [orders]), now = useMemo(() => unitsByHour(orders), [orders]), was = useMemo(() => (before?.length ? unitsByHour(before) : null), [before]);
  const past = (before ? counted(before) : null)?.filter((o) => Date.parse(o.createdAt) <= cut).reduce((a, o) => a + o.total, 0) ?? 0, change = past ? Math.round(((stats.sales - past) / past) * 100) : null;
  const today = period === "today", live = counted(orders), delivered = live.filter((o) => o.delivered).length, share = stats.totalUnits ? stats.knownUnits / stats.totalUnits : 0;
  const pays = Object.entries(stats.payment).sort((a, b) => b[1].amount - a[1].amount), payColor = useColors(pays.map((p) => p[0])), top = Math.max(1, pays[0]?.[1].amount ?? 1);
  if (!dish) return null;
  return <div className="sb">
    <Kpi label={w.sold} value={money(stats.sales)}>{change == null ? many(parts.units, "plato vendido", "platos vendidos") : <><b className={change < 0 ? "down" : "up"}>{change < 0 ? "▼" : "▲"} {Math.abs(change)} %</b> {w.than}</>}</Kpi>
    <Kpi label="Pedidos" value={String(stats.orders)} ring={today && delivered > 0 && <Ring part={delivered / Math.max(1, live.length)} color={CHART[0]!} label={`${delivered} de ${live.length} entregados`} />}>{today && delivered > 0 ? `${many(delivered, "entregado", "entregados")}, ${live.length - delivered} en curso` : `${many(stats.confirmed, "aceptado", "aceptados")}${stats.pending ? `, ${stats.pending} sin responder` : ""}`}</Kpi>
    <Kpi label="Ticket promedio" value={money(stats.ticket)}>{money(stats.sales)} ÷ {many(stats.orders, "pedido", "pedidos")}</Kpi>
    <Kpi label="Ganancia de los platos" value={stats.knownUnits ? money(stats.margin) : "Sin costos"} ring={share === 1 && stats.sales > 0 && <Ring part={stats.margin / stats.sales} color={CHART[2]!} label="Parte de la venta que te queda" />}>{share === 1 ? "Venta menos costo de los platos" : stats.knownUnits ? `Con el costo del ${Math.round(share * 100)} % de lo vendido` : "Escribe el costo de tus platos y aquí verás cuánto te dejan"}</Kpi>

    <Card span="sb-8" title="Qué se está vendiendo" note="Una barra por plato. Sube con cada unidad vendida" side={<span className="sb-live">En vivo</span>}>
      <Columns dishes={sold.slice(0, 12)} color={color} on={dish.id} pick={pick} />{sold.length > 12 && <p className="sb-hint">Aquí van los 12 más vendidos. {sold.length === 13 ? "El otro está" : `Los otros ${sold.length - 12} están`} en la tabla de abajo.</p>}</Card>
    <Detail dish={dish} orders={orders} color={color(dish.id)} onEdit={onEditItem && (() => onEditItem(dish.id))} onOrder={onOrder} />

    <Card span="sb-12" title={`De dónde salen los ${money(stats.sales)}`} note="La suma de los pedidos de este período, sin los cancelados">
      <div className="sb-way"><div><small>{many(parts.units, "plato", "platos")}</small><b>{money(parts.dishes)}</b></div><i>+</i><div><small>Adiciones</small><b>{money(parts.extras)}</b></div><i>=</i><div className="r"><small>{w.sold}</small><b>{money(parts.total)}</b></div>{parts.tips > 0 && <div className="aside"><small>Propinas, aparte</small><b>{money(parts.tips)}</b></div>}</div>
      {parts.cancelled > 0 && <p className="sb-hint">No suma lo cancelado: {many(parts.cancelled, "pedido", "pedidos")} por {money(parts.cancelledAmount)}.</p>}</Card>

    <Hours span="sb-4" now={now} was={was} wasLabel={w.was} />
    <Card span="sb-4" title="Cómo te piden" note={many(stats.orders, "pedido", "pedidos")}><div className="sb-rings">{([["mesa", "En la mesa", 0], ["domicilio", "Domicilio", 4], ["recoger", "Recoger", 5]] as const).map(([k, label, c]) => <div key={k}><Ring size={100} part={stats.delivery[k].count / Math.max(1, stats.orders)} color={CHART[c]!} label={`${label}: ${stats.delivery[k].count}`} /><b>{label}</b><small>{many(stats.delivery[k].count, "pedido", "pedidos")}</small><small>{money(stats.delivery[k].amount)}</small></div>)}</div></Card>
    <Card span="sb-4" title="Cómo te pagan" note="Lo que eligió cada cliente">{pays.map(([name, v], i) => <div className="sb-pay" key={name}><span>{String(i + 1).padStart(2, "0")}</span><div><p><b>{payName("es", name)}</b><small>{many(v.count, "pedido", "pedidos")}</small><strong>{money(v.amount)}</strong></p><u><i style={{ width: `${Math.max(2, (v.amount / top) * 100)}%`, "--c": payColor(name) } as CSSProperties} /></u></div></div>)}</Card>
    <Table dishes={sold} color={color} sales={stats.sales} onEditItem={onEditItem} />
  </div>;
}
