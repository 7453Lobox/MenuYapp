import { useMemo, useState, type ReactNode } from "react";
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
import { BACKUP, useStaffLive } from "@/components/admin/pos/shared";
import { getDashboardOrders, setOrderStatus } from "@/lib/dashboard.functions";
import {
  DELIVERY_LABEL, QUADRANT_ADVICE, QUADRANT_LABEL, STATUS_LABEL,
  dashboardDishes, menuEngineering, periodRange, summarizeOrders,
  type DashboardOrder, type EngineeringItem, type HourStat, type ItemStat,
  type OrderStatus, type Period, type Quadrant,
} from "@/lib/dashboard";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";

const PERIODS: { id: Period; label: string }[] = [
  { id: "today", label: "Hoy" }, { id: "week", label: "Esta semana" }, { id: "month", label: "Este mes" }, { id: "custom", label: "Personalizado" },
];
const QUADRANTS: Quadrant[] = ["star", "horse", "puzzle", "dog"];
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

function Kpi({ label, value, note, icon, featured = false }: { label: string; value: string; note: string; icon: ReactNode; featured?: boolean }) {
  return (
    <article className={`dash-kpi ${featured ? "featured" : ""}`}>
      <div className="dash-kpi-top"><span>{label}</span>{icon}</div>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

const short = (n: number) => { const d = CURRENCIES[local().currency].decimals; return new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 1 }).format(n / 10 ** d); };
function DailyBars({ data }: { data: { day: string; amount: number; count: number }[] }) {
  if (!data.length) return <Empty>Las ventas por día aparecerán con el primer pedido.</Empty>;
  const max = Math.max(...data.map((d) => d.amount), 1);
  return (
    <div className="dash-chart-scroll">
      <div className="dash-bars" style={{ minWidth: `${Math.max(280, data.length * 48)}px` }}>
        {data.map((d) => (
          <div className="dash-bar-col" key={d.day} title={`${shortDay(d.day)}: ${money(d.amount)} · ${d.count} pedidos`}>
            <span className="dash-bar-value">{d.amount ? (data.length > 7 ? short(d.amount) : money(d.amount)) : ""}</span>
            <div className="dash-bar-track"><div className="dash-bar" style={{ height: `${Math.max(4, (d.amount / max) * 100)}%` }} /></div>
            <small>{shortDay(d.day)}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function HourBars({ data }: { data: HourStat[] }) {
  const active = data.filter((h) => h.count > 0);
  if (!active.length) return <Empty>Aquí verás a qué horas llegan más pedidos.</Empty>;
  const max = Math.max(...active.map((h) => h.count));
  return (
    <div className="dash-hour-list">
      {active.sort((a, b) => a.hour - b.hour).map((h) => (
        <div className="dash-meter" key={h.hour}>
          <span>{String(h.hour).padStart(2, "0")}:00</span>
          <div><i style={{ width: `${(h.count / max) * 100}%` }} /></div>
          <b>{h.count}</b>
        </div>
      ))}
    </div>
  );
}

function Ranking({ items, least }: { items: ItemStat[]; least?: boolean }) {
  if (!items.length) return <Empty>{least ? "Cuando haya ventas podrás comparar los platos con menor salida." : "Los platos más pedidos aparecerán aquí."}</Empty>;
  return (
    <div className="dash-ranking">
      {items.map((item, index) => (
        <article key={item.id} className="dash-rank-row">
          <span className="dash-rank-number">{index + 1}</span>
          {item.img ? <img src={item.img} alt="" /> : <span className="dash-rank-placeholder"><UtensilsCrossed size={18} /></span>}
          <div><h4>{item.name}</h4><p>{money(item.sales)} en ventas</p></div>
          <strong>{item.units}<small> uds.</small></strong>
        </article>
      ))}
    </div>
  );
}

function Extras({ title, data }: { title: string; data: { name: string; units: number; amount: number }[] }) {
  return (
    <div className="dash-extras">
      <h4>{title}</h4>
      {!data.length ? <p className="text-sm text-muted-foreground">Aún no hay selecciones registradas.</p> : data.map((x, index) => (
        <div key={x.name}><span><b>{index + 1}</b>{x.name}</span><strong>{x.units} uds.{x.amount > 0 && ` · ${money(x.amount)}`}</strong></div>
      ))}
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
        <line x1="45" y1="285" x2="570" y2="285" className="ks-axis" />
        <line x1="45" y1="30" x2="45" y2="285" className="ks-axis" />
        <line x1={x(xLine)} y1="30" x2={x(xLine)} y2="285" className="ks-threshold" />
        <line x1="45" y1={y(yLine)} x2="570" y2={y(yLine)} className="ks-threshold" />
        <text x="307" y="318" textAnchor="middle">Popularidad (% de unidades de la categoría)</text>
        <text x="14" y="24">Margen</text>
        <text x="570" y={Math.max(40, y(yLine) - 7)} textAnchor="end">Promedio {money(yLine)}</text>
        {items.map((item) => (
          <circle key={item.id} cx={x(item.popularity)} cy={y(item.unitMargin)} r={Math.min(13, 6 + Math.sqrt(item.units))} className={`ks-dot ${item.quadrant}`}>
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
                <article className={`dash-quadrant ${q}`} key={q}>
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

function OrderDetail({ order, close, update, busy }: { order: DashboardOrder; close: () => void; update: (status: OrderStatus) => void; busy: boolean }) {
  const dial = country(useTenant().country).dial;
  return (
    <div className="overlay" onClick={close} role="presentation">
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Detalle del pedido" data-order-id={order.id} onClick={(e) => e.stopPropagation()}>
        <button className="sheet-x" onClick={close} aria-label="Cerrar"><XCircle size={18} /></button>
        <div className="sheet-body dash-order-detail">
          <p className="sheet-cat">{orderTime(order.createdAt)}</p>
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
            {order.status !== "pending" && <button className="btn-ghost" disabled={busy} onClick={() => update("pending")}><RefreshCw size={16} /> Volver a pendiente</button>}
            {order.status !== "cancelled" && <button className="btn-ghost danger" disabled={busy} onClick={() => update("cancelled")}><XCircle size={16} /> Cancelar pedido</button>}
          </div>
        </div>
      </section>
    </div>
  );
}

export function DashboardPanel({ items, categories, onEditItem, todayOnly = false }: { items: AdminItem[]; categories: AdminMenu["categories"]; onEditItem: ((itemId: string) => void) | undefined; todayOnly?: boolean | undefined }) {
  const qc = useQueryClient();
  const fetchOrders = useServerFn(getDashboardOrders);
  const changeStatus = useServerFn(setOrderStatus);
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
  const star = stats.top[0];
  const mainChannel = (Object.entries(stats.delivery) as [keyof typeof stats.delivery, { count: number }][]).sort((a, b) => b[1].count - a[1].count)[0];
  const coverage = stats.totalUnits ? Math.round((stats.knownUnits / stats.totalUnits) * 100) : 0;

  return (
    <section className="dashboard">
      <div className="dash-hero">
        <div><p>Centro de control</p><h2>Resumen</h2><span>Las cifras se alimentan automáticamente con cada pedido enviado a WhatsApp.</span></div>
        <button className="icon-btn ghost" onClick={() => query.refetch()} aria-label="Actualizar estadísticas" title="Actualizar"><RefreshCw size={17} className={query.isFetching ? "animate-spin" : ""} /></button>
      </div>

      <div className="dash-periods" role="group" aria-label="Período de estadísticas">
        <CalendarDays size={17} />
        {(todayOnly ? PERIODS.filter((p) => p.id === "today") : PERIODS).map((p) => <button key={p.id} className={period === p.id ? "on" : ""} onClick={() => setPeriod(p.id)}>{p.label}</button>)}
      </div>
      {period === "custom" && !todayOnly && <div className="dash-custom-dates">
        <label>Desde<input type="date" className="adm-field" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} /></label>
        <label>Hasta<input type="date" className="adm-field" value={customTo} min={customFrom} max={today} onChange={(e) => setCustomTo(e.target.value)} /></label>
      </div>}

      {query.isLoading ? <div className="dash-loading"><RefreshCw className="animate-spin" /> Cargando estadísticas…</div>
        : query.isError ? <div className="dash-loading">No se pudieron cargar las estadísticas. <button onClick={() => query.refetch()}>Reintentar</button></div>
        : <>
          {demoCount > 0 && <p className="dash-notice">Estás viendo {demoCount} pedido{demoCount === 1 ? "" : "s"} de prueba en este período. Sirven para mostrar cómo se ven las estadísticas; no afectan tus ventas reales.</p>}
          {query.data?.truncated && <p className="dash-notice">Este rango supera 1.000 pedidos. Acorta las fechas para ver todas las cifras.</p>}
          <div className="dash-kpis">
            <Kpi featured label="Ventas registradas" value={money(stats.sales)} note="Todos los pedidos enviados" icon={<CircleDollarSign size={20} />} />
            <Kpi label="Pedidos" value={String(stats.orders)} note={`${stats.pending} pendientes · ${stats.confirmed} confirmados`} icon={<ReceiptText size={20} />} />
            <Kpi label="Ticket promedio" value={money(stats.ticket)} note="Promedio por pedido" icon={<TrendingUp size={20} />} />
            <Kpi label="Margen estimado" value={stats.knownUnits ? money(stats.margin) : "—"} note={`${coverage}% de unidades con costo`} icon={<PackageCheck size={20} />} />
            <Kpi label="Plato estrella" value={star?.name ?? "—"} note={star ? `${star.units} unidades vendidas` : "Esperando el primer pedido"} icon={<Crown size={20} />} />
            <Kpi label="Canal principal" value={mainChannel && mainChannel[1].count ? DELIVERY_LABEL[mainChannel[0]] : "—"} note={mainChannel?.[1].count ? `${mainChannel[1].count} pedidos` : "Mesa, domicilio o recoger"} icon={<ShoppingBag size={20} />} />
          </div>

          <div className="dash-grid">
            <Panel title="Ventas por día" subtitle={`${stats.orders} pedidos en el período`} icon={<BarChart3 size={19} />} className="dash-wide">
              <DailyBars data={stats.daily} />
            </Panel>
            <Panel title="Entrega" subtitle="Pedidos y ventas por modalidad" icon={<UtensilsCrossed size={19} />}>
              {!stats.orders ? <Empty>Aquí se compararán Mesa, Domicilio y Recoger.</Empty> : <div className="dash-delivery">
                {(Object.entries(stats.delivery) as [keyof typeof stats.delivery, { count: number; amount: number }][]).map(([key, value]) => (
                  <article key={key}><div><span>{DELIVERY_LABEL[key]}</span><b>{stats.orders ? Math.round((value.count / stats.orders) * 100) : 0}%</b></div><strong>{value.count} pedidos</strong><p>{money(value.amount)}</p><div className="dash-progress"><i style={{ width: `${(value.count / stats.orders) * 100}%` }} /></div></article>
                ))}
              </div>}
            </Panel>
            <Panel title="Métodos de pago" subtitle="Preferencia de los clientes" icon={<CircleDollarSign size={19} />}>
              {!stats.orders ? <Empty>Verás cómo prefieren pagar tus clientes.</Empty> : <div className="dash-payments">
                {Object.entries(stats.payment).map(([name, value]) => <div key={name}><span>{name}</span><b>{value.count}</b><strong>{money(value.amount)}</strong></div>)}
              </div>}
            </Panel>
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
      {selected && <OrderDetail order={selected} close={() => setSelectedId(null)} busy={status.isPending} update={(value) => { if (value === "cancelled") { setSelectedId(null); setCancelId(selected.id); } else status.mutate({ id: selected.id, value }); }} />}
      <ConfirmDialog open={!!cancelId} title="¿Cancelar este pedido?" text="El estado cambiará a cancelado. Según tu configuración, su valor seguirá incluido en las ventas registradas." confirmLabel="Cancelar pedido"
        onCancel={() => setCancelId(null)} onConfirm={() => { if (cancelId) status.mutate({ id: cancelId, value: "cancelled" }); }} />
    </section>
  );
}
