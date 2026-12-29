import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  BarChart3, CalendarDays, CheckCircle2, ChevronRight, CircleDollarSign, Clock3,
  CookingPot, Crown, PackageCheck, ReceiptText, RefreshCw, ShoppingBag, Sparkles,
  TrendingUp, UtensilsCrossed, XCircle,
} from "lucide-react";
import { fmt, local } from "@/lib/money";
import { choiceLines, type AdminItem, type AdminMenu } from "@/lib/menu";
import { country, CURRENCIES } from "@/lib/country";
import { useTenant } from "@/lib/site-context";
import { dayIn } from "@/lib/zone";
import { timeZone } from "@/lib/money";
import { Area, Bars, Defs, paint, Peaks, Prisms } from "@/components/admin/charts";
import { fillDates, flat, hueAt, type Hue } from "@/lib/hues";
import { SalesBoard } from "@/components/admin/SalesBoard";
import { BACKUP, usePosCall, useStaffLive } from "@/components/admin/pos/shared";
import { getDashboardOrders, setOrderStatus } from "@/lib/dashboard.functions";
import {
  DELIVERY_LABEL, QUADRANT_ADVICE, QUADRANT_LABEL, STATUS_LABEL,
  dashboardDishes, menuEngineering, periodRange, previousRange, summarizeOrders,
  type DashboardOrder, type EngineeringItem, type HourStat, type ItemStat,
  type OrderStatus, type Period, type Quadrant,
} from "@/lib/dashboard";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";

const PERIODS: { id: Period; label: string }[] = [
  { id: "today", label: "Hoy" }, { id: "week", label: "Esta semana" }, { id: "month", label: "Este mes" }, { id: "custom", label: "Elegir fechas" },
];
const TITLE: Record<Period, string> = { today: "Ventas de hoy", week: "Ventas de esta semana", month: "Ventas de este mes", custom: "Ventas por fechas" };
const longDay = (day: string) => { const t = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)); return t[0]!.toUpperCase() + t.slice(1); };
const QUADRANTS: Quadrant[] = ["star", "horse", "puzzle", "dog"];
const QUAD: Record<Quadrant, Hue> = { star: "grn", horse: "cy", puzzle: "vio", dog: "warm" };
const money = (n: number) => fmt(Math.round(n));
const shortDay = (day: string) => new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
const orderTime = (iso: string) => new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: timeZone() }).format(new Date(iso));

function Panel({ title, subtitle, icon, children, className = "" }: { title: string; subtitle?: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`dash-panel ${className}`}>
      <header className="dash-panel-head">
        <div>{icon}<h3>{title}</h3></div>
        {subtitle && <p>{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="dash-empty"><BarChart3 size={25} /><p>{children}</p></div>;
}

const short = (n: number) => { const d = CURRENCIES[local().currency].decimals; return new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 1 }).format(n / 10 ** d); };
function DailyBars({ data }: { data: { day: string; amount: number; count: number }[] }) {
  if (!data.length) return <Empty>Las ventas por día aparecerán con el primer pedido.</Empty>;
  const all = fillDates(data.map((d) => ({ k: d.day, v: d })), null);
  return all.length <= 10 ? <Prisms show={(n) => `$${short(n)}`} list={all.map((x) => ({ key: x.k, label: shortDay(x.k), n: x.v?.amount ?? 0, tip: `${shortDay(x.k)}: ${money(x.v?.amount ?? 0)}, ${x.v?.count ?? 0} pedidos` }))} />
    : <Area bare height={300} what="en ventas" labels={all.map((x) => shortDay(x.k))} show={money} short={(n) => `$${short(n)}`} lines={[{ name: "vendido", hue: "vio", values: all.map((x) => x.v?.amount ?? 0) }]} />;
}

function HourBars({ data }: { data: HourStat[] }) {
  const on = data.filter((h) => h.count > 0).map((h) => h.hour);
  if (!on.length) return <Empty>Aquí verás a qué horas llegan más pedidos.</Empty>;
  const from = Math.min(...on), to = Math.max(...on), max = Math.max(...data.map((h) => h.count));
  return <Peaks height={200} list={data.filter((h) => h.hour >= from && h.hour <= to).map((h) => ({ key: String(h.hour), label: `${h.hour % 12 || 12}${h.hour < 12 ? "am" : "pm"}`, n: h.count, hue: h.count === max ? "pink" as const : h.count > max / 2 ? "vio" as const : "cy" as const }))} />;
}

function Ranking({ items, least }: { items: ItemStat[]; least?: boolean }) {
  if (!items.length) return <Empty>{least ? "Cuando haya ventas podrás comparar los platos con menor salida." : "Los platos más pedidos aparecerán aquí."}</Empty>;
  return <Bars list={items.map((x, i) => ({ key: x.id, name: x.name, n: x.units, hue: least ? "gray" : hueAt(i), note: `${money(x.sales)} en ventas`, end: `${x.units} uds.`, img: x.img ? <img src={x.img} alt="" loading="lazy" /> : <span className="dash-rank-placeholder"><UtensilsCrossed size={18} /></span> }))} />;
}

function Extras({ title, data }: { title: string; data: { name: string; units: number; amount: number }[] }) {
  return (
    <div className="dash-extras">
      <h4>{title}</h4>
      {!data.length ? <p className="text-sm text-muted-foreground">Aún no hay selecciones registradas.</p> : <Bars list={data.map((x) => ({ key: x.name, name: x.name, n: x.units, end: `${x.units} uds.${x.amount > 0 ? ` · ${money(x.amount)}` : ""}` }))} />}
    </div>
  );
}

function Scatter({ items, xLine, yLine }: { items: EngineeringItem[]; xLine: number; yLine: number }) {
  if (!items.length) return null;
  const minY = Math.min(0, ...items.map((i) => i.unitMargin));
  const maxY = Math.max(1, ...items.map((i) => i.unitMargin));
  const x = (v: number) => 45 + (Math.min(100, v) / 100) * 525;
  const y = (v: number) => 285 - ((v - minY) / (maxY - minY || 1)) * 240;
  return (
    <div className="dash-scatter-wrap">
      <svg className="dash-scatter" viewBox="0 0 600 330" role="img" aria-label="Gráfica de popularidad y margen por plato">
        {([["puzzle", 45, 30, x(xLine), y(yLine)], ["star", x(xLine), 30, 570, y(yLine)], ["dog", 45, y(yLine), x(xLine), 285], ["horse", x(xLine), y(yLine), 570, 285]] as const).map(([q, a, b, c, d]) => <g key={q}><rect x={a} y={b} width={Math.max(0, c - a)} height={Math.max(0, d - b)} fill={flat(QUAD[q])} opacity=".1" />{c - a > 90 && d - b > 34 && <text x={c - 10} y={q === "star" || q === "puzzle" ? b + 20 : d - 11} textAnchor="end" className="ks-name">{QUADRANT_LABEL[q]}</text>}</g>)}
        <line x1="45" y1="285" x2="570" y2="285" className="ks-axis" />
        <line x1="45" y1="30" x2="45" y2="285" className="ks-axis" />
        <line x1={x(xLine)} y1="30" x2={x(xLine)} y2="285" className="ks-threshold" />
        <line x1="45" y1={y(yLine)} x2="570" y2={y(yLine)} className="ks-threshold" />
        <text x="307" y="318" textAnchor="middle">Popularidad (% de unidades de la categoría)</text>
        <text x="14" y="24">Margen</text>
        <text x="570" y={Math.max(40, y(yLine) - 7)} textAnchor="end">Promedio {money(yLine)}</text>
        {items.map((item) => (
          <circle key={item.id} cx={x(item.popularity)} cy={y(item.unitMargin)} r={Math.min(13, 6 + Math.sqrt(item.units))} className="ks-dot" fill={paint(QUAD[item.quadrant])}>
            <title>{`${item.name}: ${item.popularity.toFixed(1)}% popularidad · ${money(item.unitMargin)} margen`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

function Engineering({ stats, categories, onEditItem }: { stats: ItemStat[]; categories: AdminMenu["categories"]; onEditItem: ((itemId: string) => void) | undefined }) {
  const [picked, setCategory] = useState("");
  const category = picked || categories[0]?.id || "";
  const result = useMemo(() => menuEngineering(stats, category), [stats, category]);
  const current = categories.find((c) => c.id === category);
  return (
    <Panel title="Ingeniería de menú" subtitle="Método de Kasavana y Smith · popularidad × margen de contribución" icon={<Sparkles size={19} />} className="dash-wide">
      <div className="dash-engine-tools">
        <label>Categoría
          <select className="adm-field" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option value={c.id} key={c.id}>{c.name}</option>)}
          </select>
        </label>
        <div className="dash-thresholds">
          <span>Popularidad de corte <b>{result.popularityThreshold.toFixed(1)}%</b></span>
          <span>Margen promedio <b>{result.knownUnits ? money(result.marginThreshold) : "Sin datos"}</b></span>
        </div>
      </div>
      {!result.categoryUnits ? <Empty>Registra pedidos de {current?.name ?? "esta categoría"} para construir la matriz.</Empty> : (
        <>
          <Scatter items={result.items} xLine={result.popularityThreshold} yLine={result.marginThreshold} />
          <div className="dash-quadrants">
            {QUADRANTS.map((q) => {
              const list = result.items.filter((i) => i.quadrant === q).sort((a, b) => b.units - a.units);
              return (
                <article className="dash-quadrant" style={{ "--q": flat(QUAD[q]) } as CSSProperties} key={q}>
                  <h4>{QUADRANT_LABEL[q]} <span>{list.length}</span></h4>
                  <p>{QUADRANT_ADVICE[q]}</p>
                  {list.length ? <ul>{list.map((i) => <li key={i.id}><span>{i.name}</span><b>{i.popularity.toFixed(1)}% · {money(i.unitMargin)}</b></li>)}</ul> : <small>Sin platos en este cuadrante.</small>}
                </article>
              );
            })}
          </div>
        </>
      )}
      {!!result.withoutCost.length && (
        <div className="dash-cost-warning">
          <div><CookingPot size={19} /><p><b>{result.withoutCost.length} platos sin costo de insumos.</b> No se clasifican hasta conocer su margen real.</p></div>
          <div className="dash-cost-chips">
            {result.withoutCost.slice(0, 8).map((i) => onEditItem ? (
              <button key={i.id} onClick={() => onEditItem(i.id)}>{i.name}<ChevronRight size={13} /></button>
            ) : <span key={i.id}>{i.name}</span>)}
          </div>
        </div>
      )}
    </Panel>
  );
}

function OrderDetail({ order, close, update, deliver, busy }: { order: DashboardOrder; close: () => void; deliver: () => void; update: (status: OrderStatus) => void; busy: boolean }) {
  const dial = country(useTenant().country).dial;
  return (
    <div className="overlay" onClick={close} role="presentation">
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Detalle del pedido" data-order-id={order.id} onClick={(e) => e.stopPropagation()}>
        <button className="sheet-x" onClick={close} aria-label="Cerrar"><XCircle size={18} /></button>
        <div className="sheet-body dash-order-detail">
          <p className="sheet-cat">{order.code ? `#${order.code}, ` : ""}{orderTime(order.createdAt)}</p>
          <h3 className="sheet-title">{order.customerName}</h3>
          <p className={`dash-status ${order.status}`}>{STATUS_LABEL[order.status]}</p>
          <div className="dash-order-meta">
            <span>{DELIVERY_LABEL[order.delivery]}{order.delivery === "mesa" ? ` ${order.tableNumber}` : ""}</span>
            <span>{order.payment}</span><strong>{money(order.total)}</strong>
          </div>
          <a className="btn-ghost sm" href={`tel:${order.customerPhone.startsWith("+") ? order.customerPhone : `+${dial}${order.customerPhone}`}`}>Llamar al {order.customerPhone}</a>
          {order.address && <p><b>Dirección:</b> {order.address}</p>}
          <div className="dash-order-lines">
            {order.items.map((line) => (
              <article key={line.id}>
                <div><b>{line.quantity} × {line.name}</b><strong>{money(line.lineTotal)}</strong></div>
                {choiceLines(line.options, fmt).map((x) => <p key={x}>{x}</p>)}
                {line.note && <p>Nota: {line.note}</p>}
              </article>
            ))}
          </div>
          {order.cashWith && <p><b>Paga con:</b> {order.cashWith}</p>}
          {order.notes && <p><b>Notas:</b> {order.notes}</p>}
          <div className="dash-order-actions">
            {order.status !== "confirmed" && <button className="btn-fire" disabled={busy} onClick={() => update("confirmed")}><CheckCircle2 size={16} /> Confirmar</button>}
            {order.status === "confirmed" && !order.delivered && !order.demo && <button className="btn-fire" disabled={busy} onClick={deliver}><PackageCheck size={16} /> Marcar entregado</button>}
            {order.status !== "pending" && !order.delivered && !order.paid && <button className="btn-ghost" disabled={busy} onClick={() => update("pending")}><RefreshCw size={16} /> Volver a pendiente</button>}
            {order.status !== "cancelled" && !order.paid && <button className="btn-ghost danger" disabled={busy} onClick={() => update("cancelled")}><XCircle size={16} /> Cancelar pedido</button>}
          </div>
          {order.paid && order.status !== "cancelled" && <p className="text-sm text-muted-foreground">Ya está cobrado. Para cancelarlo, un administrador primero anula su comprobante en Caja.</p>}
        </div>
      </section>
    </div>
  );
}

export function DashboardPanel({ items, categories, onEditItem, todayOnly = false, welcome }: { items: AdminItem[]; categories: AdminMenu["categories"]; onEditItem: ((itemId: string) => void) | undefined; todayOnly?: boolean | undefined; /** Shortcuts and the link of the menu: first while there are no sales, then under them. */ welcome?: ReactNode }) {
  const qc = useQueryClient();
  const fetchOrders = useServerFn(getDashboardOrders);
  const changeStatus = useServerFn(setOrderStatus), call = usePosCall();
  const [period, setPeriod] = useState<Period>("today");
  const [today] = useState(() => dayIn());
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const range = useMemo(() => periodRange(period, today, customFrom, customTo), [period, today, customFrom, customTo]);
  const validRange = customFrom <= customTo;
  const query = useQuery({
    queryKey: ["dashboard-orders", range.from, range.to],
    queryFn: () => fetchOrders({ data: { from: range.from, to: range.to } }),
    enabled: validRange,
    refetchInterval: BACKUP,
  });
  useStaffLive({ orders: [["dashboard-orders"]], tables: [["dashboard-orders"]] });
  const dishes = useMemo(() => dashboardDishes(items), [items]);
  const stats = useMemo(() => summarizeOrders(query.data?.orders ?? [], dishes), [query.data, dishes]);
  const demoCount = useMemo(() => (query.data?.orders ?? []).filter((o) => o.demo).length, [query.data]);
  const selected = query.data?.orders.find((o) => o.id === selectedId) ?? null;
  const status = useMutation({
    mutationFn: ({ id, value }: { id: string; value: OrderStatus }) => changeStatus({ data: { id, status: value } }),
    onSuccess: (_d, v) => {
      toast.success(v.value === "confirmed" ? "Pedido confirmado" : v.value === "cancelled" ? "Pedido cancelado" : "Pedido devuelto a pendientes");
      qc.invalidateQueries({ queryKey: ["dashboard-orders"] });
      setCancelId(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo actualizar"),
  });
  // Same days one week or month before. Cashiers only see today, so for them there is nothing to compare.
  const back = todayOnly ? null : previousRange(period, today);
  const old = useQuery({ queryKey: ["dashboard-before", back?.from, back?.to], queryFn: () => fetchOrders({ data: back! }), enabled: !!back, staleTime: 600_000 });
  const cut = back ? Date.parse(back.from) + (Date.now() - Date.parse(range.from)) : 0;
  const deliver = useMutation({
    mutationFn: (id: string) => call({ action: "deliver", id }),
    onSuccess: () => { toast.success("Pedido entregado. El cliente ya lo ve"); setSelectedId(null); void qc.invalidateQueries({ queryKey: ["dashboard-orders"] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo actualizar"),
  });

  return (
    <section className="dashboard">
      <div className="dash-hero">
        <div><h2>{TITLE[period]}</h2><span>{period === "today" ? `${longDay(today)}. ` : ""}Se actualiza sola con cada pedido.</span></div>
        <div className="dash-periods" role="group" aria-label="Período de estadísticas">
          {(todayOnly ? PERIODS.filter((p) => p.id === "today") : PERIODS).map((p) => <button key={p.id} type="button" className={period === p.id ? "on" : ""} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>{p.label}</button>)}
        </div>
      </div>
      {period === "custom" && !todayOnly && <div className="dash-custom-dates">
        <label>Desde<input type="date" className="adm-field" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} /></label>
        <label>Hasta<input type="date" className="adm-field" value={customTo} min={customFrom} max={today} onChange={(e) => setCustomTo(e.target.value)} /></label>
      </div>}

      <Defs />
      {query.isLoading ? <div className="dash-loading"><RefreshCw className="animate-spin" /> Cargando estadísticas…</div>
        : query.isError ? <div className="dash-loading">No se pudieron cargar las estadísticas. <button onClick={() => query.refetch()}>Reintentar</button></div>
        : <>
          {demoCount > 0 && <p className="dash-notice">Estás viendo {demoCount} pedido{demoCount === 1 ? "" : "s"} de prueba en este período. Sirven para mostrar cómo se ven las estadísticas; no afectan tus ventas reales.</p>}
          {query.data?.truncated && <p className="dash-notice">Este rango supera 1.000 pedidos. Acorta las fechas para ver todas las cifras.</p>}
          {!stats.orders ? <>{welcome}<div className="sb-card sb-none"><BarChart3 size={34} /><h3>Todavía no hay ventas en este período</h3><p>Con el primer pedido aparece aquí una barra por cada plato y sube con cada unidad que vendas.</p></div></>
            : <><SalesBoard orders={query.data?.orders ?? []} before={old.data?.orders ?? null} cut={cut} stats={stats} period={period} onEditItem={onEditItem} onOrder={setSelectedId} />{welcome}</>}

          <div className="dash-grid">
            {period !== "today" && <Panel title="Ventas por día" subtitle={`${stats.orders} pedidos en el período`} icon={<BarChart3 size={19} />} className="dash-wide">
              <DailyBars data={stats.daily} />
            </Panel>}
            <Panel title="5 más vendidos" subtitle="Unidades y aporte a ventas" icon={<Crown size={19} />}><Ranking items={stats.top} /></Panel>
            <Panel title="5 menos vendidos" subtitle="Incluye platos sin ventas en el período" icon={<TrendingUp size={19} />}><Ranking items={stats.bottom} least /></Panel>
            <Panel title="Horas pico" subtitle="Pedidos según la hora de envío" icon={<Clock3 size={19} />}><HourBars data={stats.hourly} /></Panel>
            <Panel title="Opciones más elegidas" subtitle="Tamaños, acompañantes y extras que más piden" icon={<CookingPot size={19} />}>
              <div className="dash-extras-grid"><Extras title="Incluidas" data={stats.choices} /><Extras title="Extras con costo" data={stats.extras} /></div>
            </Panel>
            <Engineering stats={stats.items} categories={categories} onEditItem={onEditItem} />

            <Panel title="Pedidos recientes" subtitle="Confirma, cancela o revisa el detalle" icon={<ReceiptText size={19} />} className="dash-wide">
              {!stats.recent.length ? <Empty>El próximo pedido enviado a WhatsApp aparecerá aquí como pendiente.</Empty> : <div className="dash-orders">
                <div className="dash-order-row dash-order-header"><span>Cliente / fecha</span><span>Entrega</span><span>Pago</span><span>Total</span><span>Estado</span><span /></div>
                {stats.recent.map((order) => <div className="dash-order-row" key={order.id}>
                  <button className="dash-customer" onClick={() => setSelectedId(order.id)}><b>{order.customerName}</b><small>{orderTime(order.createdAt)}</small></button>
                  <span>{DELIVERY_LABEL[order.delivery]}{order.delivery === "mesa" ? ` ${order.tableNumber}` : ""}</span>
                  <span>{order.payment}</span><strong>{money(order.total)}</strong>
                  <span className={`dash-status ${order.status}`}>{STATUS_LABEL[order.status]}</span>
                  <button className="icon-btn ghost" onClick={() => setSelectedId(order.id)} aria-label={`Ver pedido de ${order.customerName}`}><ChevronRight size={17} /></button>
                </div>)}
              </div>}
            </Panel>
          </div>
        </>}
      {selected && <OrderDetail order={selected} close={() => setSelectedId(null)} busy={status.isPending || deliver.isPending} deliver={() => deliver.mutate(selected.id)} update={(value) => { if (value === "cancelled") { setSelectedId(null); setCancelId(selected.id); } else status.mutate({ id: selected.id, value }); }} />}
      <ConfirmDialog open={!!cancelId} title="¿Cancelar este pedido?" text="El cliente verá que fue cancelado y su valor dejará de sumar en tus ventas." confirmLabel="Cancelar pedido"
        onCancel={() => setCancelId(null)} onConfirm={() => { if (cancelId) status.mutate({ id: cancelId, value: "cancelled" }); }} />
    </section>
  );
}
