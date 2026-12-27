import { useEffect, useState, type ReactNode } from "react";
import { FlaskConical } from "lucide-react";
import { country } from "@/lib/country";
import type { BoardPeriod } from "@/lib/control";
import { cop } from "@/lib/money";
import { methodName } from "@/lib/payment-notice";
import { Area, Bars, Key, Peaks, Pin, Prism, Ring, useWidth } from "@/components/admin/charts";
import { hueAt, HUES, type Hue } from "@/lib/hues";
import { Card, Loading, num, place, shortDay, TZ, useAsk, useFilter, type Of } from "./shared";

type Data = Of<"board">;
const PERIODS: [BoardPeriod, string, string][] = [["today", "Hoy", "hoy"], ["week", "Esta semana", "esta semana"], ["month", "Este mes", "este mes"], ["year", "Este año", "este año"]];
/** The colour belongs to the thing, not to its position: Nequi is always violet. */
const PLAN: Record<string, Hue> = { pro: "vio", esencial: "pink", multi: "cy", web: "warm" }, METHOD: Record<string, Hue> = { breb: "pink", nequi: "vio", wompi: "warm", bancolombia: "cy", daviplata: "grn" }, LAND: Record<string, Hue> = { CO: "pink", MX: "vio", ES: "cy" };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null), many = (n: number, one: string, more: string) => `${num(n)} ${n === 1 ? one : more}`;
const monthName = (m: string) => { const t = new Date(`${m}-15T12:00:00`).toLocaleDateString("es-CO", { month: "short" }).replace(".", ""); return t[0]!.toUpperCase() + t.slice(1, 3); };

export function Board({ extra }: { extra?: ReactNode }) {
  const [period, setPeriod] = useState<BoardPeriod>("month"), q = useAsk("board", { action: "board", tz: TZ, period }, { refetchInterval: 60_000 }), { go } = useFilter(), d = q.data;
  const said = PERIODS.find((p) => p[0] === (d?.period ?? period))![2];
  return <>
    <div className="bd-top"><div><h1>Dashboard</h1><p>Todos los restaurantes de la plataforma</p></div><div className="bd-seg" role="group" aria-label="Período">{PERIODS.map(([k, l]) => <button key={k} type="button" className={period === k ? "on" : ""} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}</div></div>
    {extra}
    {!d ? <Loading error={q.isError} /> : <>
      {d.sample && <p className="su-hint"><FlaskConical size={18} /><span>Estás viendo datos de prueba junto con los reales. <button type="button" className="su-link" onClick={() => go({ tab: "pruebas" })}>Administrarlos</button></span></p>}
      <div className="bd">
        <Card className="bd-5" title="Restaurantes por plan" note={many(d.clients, "cliente activo", "clientes activos")}><Plans d={d} /></Card>
        <Card className="bd-7" title="Tu mes de un vistazo" note="Del cobro a la renovación, siempre del mes en curso"><Month d={d} />
          <div className="bd-todo"><button type="button" onClick={() => go({ tab: "pagos" })}><b>{num(d.todo.pending)}</b><span>{d.todo.pending === 1 ? "pago por revisar" : "pagos por revisar"}</span></button><button type="button" onClick={() => go({ tab: "restaurantes" })}><b>{num(d.todo.ending)}</b><span>{d.todo.ending === 1 ? "plan vence" : "planes vencen"} en 7 días{d.todo.late > 0 && `, ${num(d.todo.late)} ya ${d.todo.late === 1 ? "venció" : "vencieron"}`}</span></button><button type="button" onClick={() => go({ tab: "interesados" })}><b>{num(d.todo.leads)}</b><span>{d.todo.leads === 1 ? "interesado" : "interesados"} sin responder</span></button></div></Card>
        <Card className="bd-8" title="Pedidos de toda la plataforma" note={`Sin los cancelados, ${said}, por ${d.period === "today" ? "hora" : d.period === "year" ? "mes" : "día"}`} end={<Key list={[["Domicilio y recoger", "vio"], ["En la mesa", "warm"]]} />}><Curve d={d} /></Card>
        <Card className="bd-4" title="Cómo te pagan los restaurantes" note={`Dinero recibido ${said}, sin lo devuelto`}><Methods d={d} /></Card>
        <Card className="bd-7" title="Dónde están" note={`Restaurantes por país y lo que te pagaron ${said}`}><Places d={d} />
          <div><h2>Los que más pedidos reciben</h2><p className="su-fine">{said[0]!.toUpperCase() + said.slice(1)}</p></div>
          {d.top.length ? <Bars list={d.top.map((x) => ({ key: x.slug, name: x.name, n: x.n }))} onPick={(k) => location.assign(`/superadmin/${k}`)} /> : <p className="su-none">Todavía no hay pedidos {said}.</p>}</Card>
        <div className="bd-5 bd-col"><Card title="Restaurantes nuevos" note="Por mes, últimos 6 meses"><Peaks list={d.signups.map((x, i) => ({ key: x.m, label: monthName(x.m), n: x.n, hue: hueAt(i) }))} /></Card><Card title="Del visitante al cliente" note="Últimos 30 días. De cada 12 personas de un paso, cuántas hay en el siguiente"><People d={d} /></Card></div>
      </div></>}
  </>;
}
function Plans({ d }: { d: Data }) {
  if (!d.clients) return <p className="su-none">Cuando un restaurante active su plan, lo verás aquí.</p>;
  return <div className="bd-prs">{d.plans.map((p, i) => { const v = pct(p.n, d.clients)!; return <div key={p.id} className="bd-pr"><b>{v} %</b><Prism w={84} h={Math.max(24, 2.2 * v)} hue={PLAN[p.id] ?? "grn"} text={String(i + 1).padStart(2, "0")} />
    <strong>{p.name}</strong><small>{many(p.n, "restaurante", "restaurantes")}</small></div>; })}</div>;
}
function Month({ d: { month: m, clients } }: { d: Data }) {
  const all = m.got + m.due;
  const list: [number | null, Hue, string, string][] = [[pct(m.got, all), "pink", cop(m.got), all ? `cobrado, de ${cop(all)}` : "cobrado este mes"], [pct(m.converted, m.trials), "vio", `${num(m.converted)} de ${num(m.trials)}`, "nuevos de 90 días que ya pagaron"], [pct(m.ready, m.open), "warm", `${num(m.ready)} de ${num(m.open)}`, "con platos en su menú"], [pct(m.renew, clients), "cy", `${num(m.renew)} de ${num(clients)}`, "renuevan este mes"]];
  return <div className="bd-rings">{list.map(([p, g, b, t]) => <div key={t}><Ring part={p == null ? null : p / 100} hue={g} /><b>{b}</b><small>{t}</small></div>)}</div>;
}
const label = (k: string, period: BoardPeriod, long = false) => (period === "today" ? `${Number(k)}:00` : period === "year" ? (long ? new Date(`${k}-15T12:00:00`).toLocaleDateString("es-CO", { month: "long" }) : monthName(k)) : long ? shortDay(k) : period === "week" ? new Date(`${k}T12:00:00`).toLocaleDateString("es-CO", { weekday: "short", day: "numeric" }) : String(Number(k.slice(8))));
function Curve({ d }: { d: Data }) {
  const o = d.orders, at = (long: boolean) => o.map((x) => label(x.k, d.period, long));
  return <Area labels={at(false)} long={at(true)} what="pedidos" head={d.period === "today" ? "Hora" : d.period === "year" ? "Mes" : "Día"} lines={[{ name: "domicilio y recoger", hue: "vio", values: o.map((x) => x.fuera) }, { name: "en la mesa", hue: "warm", values: o.map((x) => x.mesa) }]} />;
}
function Methods({ d }: { d: Data }) {
  const top = d.methods.slice(0, 5), rest = d.methods.slice(5).reduce((s, x) => s + x.n, 0), list = [...top, ...(rest ? [{ method: "otros", n: rest }] : [])];
  return <>{list.length ? <Bars list={list.map((x) => ({ key: x.method, name: x.method === "otros" ? "Los demás" : methodName(x.method), n: x.n, hue: METHOD[x.method] ?? "gray" }))} show={cop} /> : <p className="su-none">No has recibido pagos en este período.</p>}
    <div className="bd-due"><span>Falta por cobrar<small>Mensualidades y renovaciones que vencen antes de fin de mes</small></span><b>{cop(d.month.due)}</b></div></>;
}
function Places({ d }: { d: Data }) {
  const [w, setW] = useState<typeof import("./world") | null>(null), [box, W] = useWidth(700), left: Hue[] = HUES.filter((g) => !Object.values(LAND).includes(g));
  useEffect(() => { void import("./world").then(setW); }, []);
  const list = d.places.filter((p) => p.n || p.money), hue = (c: string, i: number): Hue => LAND[c] ?? left[i % left.length]!, k = Math.min(1.9, 880 / W) * 0.95;
  if (!list.length) return <p className="su-none">Aquí verás en qué países están tus restaurantes.</p>;
  return <><div className="bd-map" ref={box}><svg width="100%" viewBox="60 20 880 380" role="img" aria-label="Mapa con los países donde hay restaurantes">{w && Object.entries(w.WORLD).map(([c, p]) => c !== "AQ" && <path key={c} d={p} />)}
    {w && [...list].slice(0, 6).map((p, i) => ({ p, i, at: w.CENTERS[p.code] ?? w.DOTS[p.code] })).filter((x) => x.at).sort((a, b) => a.at![1] - b.at![1]).map(({ p, i, at }) => <g key={p.code} className="pin" transform={`translate(${at![0]} ${at![1]}) scale(${k})`}><title>{`${place(p.code)}: ${many(p.n, "restaurante", "restaurantes")}`}</title><Pin hue={hue(p.code, i)} n={num(p.n)} /></g>)}</svg></div>
    <div className="bd-lcs">{list.slice(0, 6).map((p, i) => <div key={p.code} className="bd-lc"><svg width="58" height="70" viewBox="-24 -60 48 62" className="pin" aria-hidden><Pin hue={hue(p.code, i)} n={num(p.n)} /></svg><u /><b>{country(p.code).name}</b><small>{cop(p.money)}</small></div>)}</div>
    {list.length > 6 && <p className="su-fine">Y {many(list.length - 6, "país más", "países más")}.</p>}</>;
}
function People({ d: { funnel: f } }: { d: Data }) {
  const list: [string, number, string][] = [["Visitaron la página", f.web, "#F52F9B"], ["Probaron una demo", f.demo, "#B03DF5"], ["Dejaron sus datos", f.leads, "#FF8A00"], ["Ya son clientes", f.clients, "#17B463"]];
  return <div>{list.map(([l, n, c], i) => { const was = i ? list[i - 1]![1] : n, k = !n ? 0 : i ? Math.max(1, Math.min(12, Math.round((12 * n) / Math.max(1, was)))) : 12; return <div key={l} className="bd-pp"><span>{l}</span><div role="img" aria-label={`${k} de cada 12`}>{Array.from({ length: 12 }, (_, j) => <i key={j} style={j < k ? { color: c } : undefined}><svg viewBox="0 0 16 34"><circle cx="8" cy="5" r="4.6" /><path d="M2 12.5a3 3 0 0 1 3-2h6a3 3 0 0 1 3 2v10h-3v11H8.6v-9H7.4v9H5v-11H2Z" /></svg></i>)}</div><b>{num(n)}</b></div>; })}</div>;
}
