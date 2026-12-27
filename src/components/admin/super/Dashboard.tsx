import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { country } from "@/lib/country";
import type { GrowthRow } from "@/lib/control";
import { CURRENCIES } from "@/lib/country";
import { cop, editMoney, money, parseMoney } from "@/lib/money";
import { Prism, Prisms, Ring, Spark } from "@/components/admin/charts";
import { across, hueAt, type Hue } from "@/lib/hues";
import { Board } from "./Board";
import { BackupState } from "./Platform";
import { Card, Change, date, fail, Loading, num, Stats, TZ, useAsk, useControl, useFilter, usePlatform } from "./shared";

const SOURCE = { dato: "Dato del restaurante", inicio: "Contra su primer mes aquí", falta: "Falta anotar el antes", pronto: "Aún es pronto para comparar" } as const;
const HOW = ["Teléfono y WhatsApp a mano", "Apps de domicilios", "Solo en el local", "Otro menú digital", "Es un negocio nuevo"];
const month = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("es-CO", { month: "short" }).slice(0, 3) + (m.endsWith("-01") ? ` ${m.slice(2, 4)}` : "");
const FIRST = 6, brief = (n: number) => `$${new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 1 }).format(n).replace(/\s/g, "")}`;
const cur = (r: GrowthRow) => country(r.country).currency;
export function Dashboard() {
  const [all, setAll] = useState(false);
  const q = useAsk("dashboard", { action: "dashboard", tz: TZ }, { refetchInterval: 60_000 }), sys = useAsk("system", { action: "system" }, { refetchInterval: 300_000 }), live = useAsk("live", { action: "live" }, { refetchInterval: 5000 }), rest = usePlatform().data?.restaurants ?? [], { go } = useFilter(), d = q.data;
  const top = <Board extra={sys.data && <BackupState b={sys.data.backup} />} />;
  if (!d) return <>{top}<Loading error={q.isError} /></>;
  const measured = d.growth.filter((g) => g.compare.orders != null), up = measured.filter((g) => g.compare.orders! > 0).length, sorted = measured.map((g) => g.compare.orders!).sort((a, b) => a - b), mid = sorted.length ? sorted[Math.floor(sorted.length / 2)]! : null, missing = d.growth.filter((g) => g.compare.source === "falta").length;
  return <>
    {top}
    <Stats list={[{ n: num(d.orders30), label: "pedidos en 30 días", note: <Change now={d.orders30} was={d.ordersPrev} /> }, { n: num(d.states.active), label: "restaurantes con plan", note: `${d.states.trial} en prueba · ${d.states.suspended} suspendidos`, onClick: () => go({ tab: "restaurantes" }) }, { n: cop(rest.filter((r) => !r.demo).reduce((s, r) => s + r.monthly, 0)), label: "ingreso mensual por planes" },
      { n: num(live.data?.restaurants.length ?? 0), label: "restaurantes conectados ahora", onClick: () => go({ tab: "mapa", ver: "restaurantes" }) }, { n: num(live.data?.total ?? 0), label: "personas viendo ahora", onClick: () => go({ tab: "mapa", ver: "ahora" }) }]} />
    <Card title="Antes y después de MenuYApp" note="Un mes de cada restaurante antes de trabajar con nosotros, frente a sus últimos 30 días.">
      {measured.length > 0 && <div className="gr-sum"><Ring part={up / measured.length} hue="grn" label={`${up} de ${measured.length} crecieron`} /><p className="su-big"><b>{up} de {measured.length}</b> {measured.length === 1 ? "restaurante comparado recibe" : "restaurantes comparados reciben"} más pedidos que antes.{mid != null && ` El cambio del restaurante típico es de ${mid > 0 ? "+" : ""}${mid} %.`}</p></div>}
      {missing > 0 && <p className="su-hint"><NotebookPen size={18} /> A {missing} {missing === 1 ? "restaurante le" : "restaurantes les"} falta el dato de antes. Pregúntale al dueño cuántos pedidos recibía al mes y anótalo: sin eso no se puede comparar.</p>}
      {!d.growth.length ? <p className="su-none">Cuando tengas restaurantes, aquí verás cuánto crece cada uno.</p> : <><p className="su-legend"><i className="was" /> Antes <i style={{ background: across("vio") }} /><i style={{ background: across("pink") }} /><i style={{ background: across("warm") }} /> Ahora</p><ul className="su-growth">{d.growth.slice(0, all ? undefined : FIRST).map((g) => <Growth key={g.slug} g={g} />)}</ul>{d.growth.length > FIRST && <button type="button" className="btn-ghost sm w-fit" onClick={() => setAll(!all)}>{all ? `Ver solo ${FIRST}` : `Ver los ${num(d.growth.length)} restaurantes`}</button>}</>}
    </Card>
    <div className="su-two"><Card title="Dinero recibido por mes" note="Pagos confirmados sin lo devuelto, en pesos colombianos."><p className="su-big"><b>{cop(d.months.reduce((s, x) => s + x.paid, 0))}</b> en 12 meses</p><Prisms list={d.months.slice(Math.max(0, d.months.findIndex((x) => x.paid > 0))).map((x, i, all) => ({ key: x.m, label: month(x.m), n: x.paid, hue: i === all.length - 1 ? "pink" : "vio", tip: `${month(x.m)}: ${cop(x.paid)}` }))} show={brief} /></Card>
      <Card title="Lo que vendieron los restaurantes" note="Últimos 30 días, sin los pedidos cancelados. Cada país en su moneda.">{d.sales.length ? <ul className="gr-sales">{d.sales.map((s, i) => <li key={s.currency}><div><small>{s.currency}</small><b>{money(s.n, s.currency as Parameters<typeof money>[1])}</b><small>{num(s.orders)} {s.orders === 1 ? "pedido" : "pedidos"}</small></div><Spark values={s.days} hue={hueAt(i)} /></li>)}</ul> : <p className="su-none">Todavía no hay ventas.</p>}</Card></div>
  </>;
}
function Pair({ label, was, now, change, show, hue }: { label: string; was: number | undefined; now: number; change: number | null; show: (n: number) => string; hue: Hue }) {
  const max = Math.max(1, was ?? 0, now), h = (n: number) => Math.max(3, (n / max) * 76);
  return <div className="gr-pair"><span>{label}</span><div>{was == null ? <p>Sin dato de antes</p> : <figure>{was > 0 && <Prism w={44} h={h(was)} hue="gray" />}<figcaption><small>Antes</small>{show(was)}</figcaption></figure>}<figure>{now > 0 && <Prism w={44} h={h(now)} hue={hue} />}<figcaption><small>Ahora</small><b>{show(now)}</b></figcaption></figure></div>
    {change != null && <em className={change < 0 ? "su-down" : change > 0 ? "su-up" : ""}>{change > 0 ? "▲ +" : change < 0 ? "▼ −" : ""}{Math.abs(change)} %</em>}</div>;
}
function Growth({ g }: { g: GrowthRow }) {
  const [edit, setEdit] = useState(false), c = g.compare, m = (n: number) => money(n, cur(g)), tight = (n: number) => (m(n).length > 9 ? new Intl.NumberFormat(cur(g) === "EUR" ? "es-ES" : "es-CO", { style: "currency", currency: cur(g), currencyDisplay: "narrowSymbol", notation: "compact", maximumFractionDigits: 1 }).format(n / 10 ** CURRENCIES[cur(g)].decimals) : m(n));
  return <li><div className="su-g-top"><div><b>{g.name}</b><small>{country(g.country).name} · con nosotros desde el {date(g.since)} ({g.days} {g.days === 1 ? "día" : "días"}) · {num(g.visits30)} visitas a su carta en 30 días</small></div><div><span className={`su-tag ${c.source === "falta" ? "alert" : "info"}`}>{SOURCE[c.source]}</span><button type="button" className="btn-ghost sm" aria-expanded={edit} onClick={() => setEdit(!edit)}><NotebookPen size={15} /> {g.baseline ? "Cambiar el antes" : "Anotar el antes"}</button></div></div>
    {edit && <Baseline g={g} onDone={() => setEdit(false)} />}
    <div className="su-pairs"><Pair label="Pedidos al mes" was={c.before?.orders} now={c.after.orders} change={c.orders} show={num} hue="vio" /><Pair label="Ventas al mes" was={c.before?.sales} now={c.after.sales} change={c.sales} show={tight} hue="pink" /><Pair label="Ticket promedio" was={c.before?.ticket} now={c.after.ticket} change={c.ticket} show={tight} hue="warm" /></div>
    {c.saved != null && c.saved > 0 && <p className="su-hint">Con la comisión de {g.baseline!.commission} % que pagaba, estas ventas le habrían costado cerca de <b>{m(c.saved)}</b> al mes. Es una estimación.</p>}
    {g.days < 30 && g.days >= 7 && <p className="su-fine">Lleva menos de un mes: el «ahora» es su ritmo actual llevado a 30 días.</p>}{g.baseline?.how && <p className="su-fine">Antes: {g.baseline.how}. Anotado el {date(g.baseline.at)}.</p>}</li>;
}
function Baseline({ g, onDone }: { g: GrowthRow; onDone: () => void }) {
  const call = useControl(), qc = useQueryClient(), b = g.baseline, [v, setV] = useState({ orders: b ? String(b.orders) : "", ticket: b ? editMoney(b.ticket, cur(g)) : "", commission: b?.commission ? String(b.commission) : "", how: b?.how ?? HOW[0]! });
  const m = useMutation({ mutationFn: (clear: boolean) => call({ data: { action: "baseline", slug: g.slug, orders: clear ? 0 : Math.round(Number(v.orders.replace(/\D/g, ""))), ticket: parseMoney(v.ticket || "0", cur(g)), commission: Number(v.commission.replace(",", ".")) || 0, how: v.how } }), onSuccess: () => { toast.success("Guardado"); void qc.invalidateQueries({ queryKey: ["control"] }); onDone(); }, onError: fail });
  return <form className="su-base" onSubmit={(e) => { e.preventDefault(); if (!Number(v.orders.replace(/\D/g, ""))) { toast.error("Escribe cuántos pedidos recibía al mes"); return; } m.mutate(false); }}>
    <label className="su-f"><span>Pedidos al mes, antes</span><input className="adm-field" inputMode="numeric" value={v.orders} onChange={(e) => setV({ ...v, orders: e.target.value })} placeholder="Ej. 300" /></label><label className="su-f"><span>Ticket promedio ({cur(g)})</span><input className="adm-field" inputMode="decimal" value={v.ticket} onChange={(e) => setV({ ...v, ticket: e.target.value })} placeholder="Ej. 32000" /></label>
    <label className="su-f"><span>Comisión que pagaba (%)</span><input className="adm-field" inputMode="decimal" value={v.commission} onChange={(e) => setV({ ...v, commission: e.target.value })} placeholder="0 si no pagaba" /></label><label className="su-f"><span>Cómo recibía los pedidos</span><select className="adm-field" value={v.how} onChange={(e) => setV({ ...v, how: e.target.value })}>{[...new Set([v.how, ...HOW])].map((h) => <option key={h}>{h}</option>)}</select></label>
    <div className="su-end"><button className="btn-fire sm" disabled={m.isPending}>Guardar</button>{b && <button type="button" className="btn-ghost sm" disabled={m.isPending} onClick={() => m.mutate(true)}>Borrar el dato</button>}<button type="button" className="btn-ghost sm" onClick={onDone}>Cancelar</button></div></form>;
}
