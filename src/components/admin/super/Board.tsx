import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FlaskConical } from "lucide-react";
import { country } from "@/lib/country";
import type { BoardPeriod } from "@/lib/control";
import { cop } from "@/lib/money";
import { methodName } from "@/lib/payment-notice";
import { Card, Loading, num, place, shortDay, TZ, useAsk, useFilter, type Of } from "./shared";

type Data = Of<"board">;
const PERIODS: [BoardPeriod, string, string][] = [["today", "Hoy", "hoy"], ["week", "Esta semana", "esta semana"], ["month", "Este mes", "este mes"], ["year", "Este año", "este año"]];
const GRAD = { pink: ["#FF4FB0", "#E8127C"], vio: ["#B84DFF", "#5A2BFF"], cy: ["#19DDF2", "#1F6BFF"], warm: ["#FFC400", "#FF5A1F"], grn: ["#9BE03C", "#0FA958"] } as const;
type G = keyof typeof GRAD;
const HUES = Object.keys(GRAD) as G[], wide = (g: G) => `linear-gradient(90deg,${GRAD[g][1]},${GRAD[g][0]})`, OUT = "#A63DF5", TABLE = "#FF8A00";
/** The colour belongs to the thing, not to its position: Nequi is always violet. */
const PLAN: Record<string, G> = { pro: "vio", esencial: "pink", multi: "cy", web: "warm" }, METHOD: Record<string, G> = { breb: "pink", nequi: "vio", wompi: "warm", bancolombia: "cy", daviplata: "grn" }, LAND: Record<string, G> = { CO: "pink", MX: "vio", ES: "cy" };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null), many = (n: number, one: string, more: string) => `${num(n)} ${n === 1 ? one : more}`;
const PIN = "M0 0C-7 -13 -21 -20 -21 -36A21 21 0 1 1 21 -36C21 -20 7 -13 0 0Z";
const monthName = (m: string) => { const t = new Date(`${m}-15T12:00:00`).toLocaleDateString("es-CO", { month: "short" }).replace(".", ""); return t[0]!.toUpperCase() + t.slice(1, 3); };

const Defs = () => <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden><defs>{HUES.map((k) => <linearGradient key={k} id={`bd-${k}`} x2="0" y2="1"><stop stopColor={GRAD[k][0]} /><stop offset="1" stopColor={GRAD[k][1]} /></linearGradient>)}
  <linearGradient id="bd-a1" x2="0" y2="1"><stop stopColor={OUT} stopOpacity=".62" /><stop offset="1" stopColor="#5A2BFF" stopOpacity=".04" /></linearGradient><linearGradient id="bd-a2" x2="0" y2="1"><stop stopColor={TABLE} stopOpacity=".42" /><stop offset="1" stopColor={TABLE} stopOpacity=".02" /></linearGradient></defs></svg>;
/** Draws at the real size, so letters are never shrunk on a phone. */
function useWidth(first: number) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(first);
  useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => { const n = Math.round(e!.contentRect.width); if (n) setW(n); }); o.observe(el); return () => o.disconnect(); }, []);
  return [ref, w] as const;
}

export function Board({ extra }: { extra?: ReactNode }) {
  const [period, setPeriod] = useState<BoardPeriod>("month"), q = useAsk("board", { action: "board", tz: TZ, period }, { refetchInterval: 60_000 }), { go } = useFilter(), d = q.data;
  const said = PERIODS.find((p) => p[0] === (d?.period ?? period))![2];
  return <>
    <div className="bd-top"><div><h1>Súper Admin</h1><p>Todos los restaurantes de la plataforma</p></div><div className="bd-seg" role="group" aria-label="Período">{PERIODS.map(([k, l]) => <button key={k} type="button" className={period === k ? "on" : ""} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}</div></div>
    {extra}
    {!d ? <Loading error={q.isError} /> : <>
      {d.sample && <p className="su-hint"><FlaskConical size={18} /><span>Estás viendo datos de prueba junto con los reales. <button type="button" className="su-link" onClick={() => go({ tab: "pruebas" })}>Administrarlos</button></span></p>}
      <Defs /><div className="bd">
        <Card className="bd-5" title="Restaurantes por plan" note={many(d.clients, "cliente activo", "clientes activos")}><Plans d={d} /></Card>
        <Card className="bd-7" title="Tu mes de un vistazo" note="Del cobro a la renovación, siempre del mes en curso"><Month d={d} />
          <div className="bd-todo"><button type="button" onClick={() => go({ tab: "pagos" })}><b>{num(d.todo.pending)}</b><span>{d.todo.pending === 1 ? "pago por revisar" : "pagos por revisar"}</span></button><button type="button" onClick={() => go({ tab: "restaurantes" })}><b>{num(d.todo.ending)}</b><span>{d.todo.ending === 1 ? "plan vence" : "planes vencen"} en 7 días{d.todo.late > 0 && `, ${num(d.todo.late)} ya ${d.todo.late === 1 ? "venció" : "vencieron"}`}</span></button><button type="button" onClick={() => go({ tab: "interesados" })}><b>{num(d.todo.leads)}</b><span>{d.todo.leads === 1 ? "interesado" : "interesados"} sin responder</span></button></div></Card>
        <Card className="bd-8" title="Pedidos de toda la plataforma" note={`Sin los cancelados, ${said}, por ${d.period === "today" ? "hora" : d.period === "year" ? "mes" : "día"}`} end={<div className="bd-key"><span><i style={{ background: OUT }} />Domicilio y recoger</span><span><i style={{ background: TABLE }} />En la mesa</span></div>}><Curve d={d} /></Card>
        <Card className="bd-4" title="Cómo te pagan los restaurantes" note={`Dinero recibido ${said}, sin lo devuelto`}><Methods d={d} /></Card>
        <Card className="bd-7" title="Dónde están" note={`Restaurantes por país y lo que te pagaron ${said}`}><Places d={d} />
          <div><h2>Los que más pedidos reciben</h2><p className="su-fine">{said[0]!.toUpperCase() + said.slice(1)}</p></div>
          {d.top.length ? <div>{d.top.map((x, i) => <button key={x.slug} type="button" className="bd-tp" onClick={() => location.assign(`/superadmin/${x.slug}`)}><span>{x.name}</span><u><i style={{ width: `${(x.n / d.top[0]!.n) * 100}%`, background: wide((["vio", "pink", "warm", "cy", "grn"] as const)[i]!) }} /></u><b>{num(x.n)}</b></button>)}</div> : <p className="su-none">Todavía no hay pedidos {said}.</p>}</Card>
        <div className="bd-5 bd-col"><Card title="Restaurantes nuevos" note="Por mes, últimos 6 meses"><Peaks d={d} /></Card><Card title="Del visitante al cliente" note="Últimos 30 días. De cada 12 personas de un paso, cuántas hay en el siguiente"><People d={d} /></Card></div>
      </div></>}
  </>;
}
function Plans({ d }: { d: Data }) {
  if (!d.clients) return <p className="su-none">Cuando un restaurante active su plan, lo verás aquí.</p>;
  return <div className="bd-prs">{d.plans.map((p, i) => { const v = pct(p.n, d.clients)!, h = Math.max(24, 2.2 * v), g = `url(#bd-${PLAN[p.id] ?? "grn"})`; return <div key={p.id} className="bd-pr"><b>{v} %</b>
    <svg width="92" height={h + 40} viewBox={`0 0 92 ${h + 40}`} aria-hidden><path d={`M4 20L46 38V${h + 38}L4 ${h + 20}Z`} fill={g} /><path d={`M88 20L46 38V${h + 38}L88 ${h + 20}Z`} fill={g} /><path d={`M88 20L46 38V${h + 38}L88 ${h + 20}Z`} opacity=".3" /><path d="M4 20L46 2L88 20L46 38Z" fill={g} /><path d="M4 20L46 2L88 20L46 38Z" fill="#fff" opacity=".32" /><text x="25" y={h + 16} textAnchor="middle">{String(i + 1).padStart(2, "0")}</text></svg>
    <strong>{p.name}</strong><small>{many(p.n, "restaurante", "restaurantes")}</small></div>; })}</div>;
}
function Month({ d: { month: m, clients } }: { d: Data }) {
  const all = m.got + m.due, L = 2 * Math.PI * 44;
  const list: [number | null, G, string, string][] = [[pct(m.got, all), "pink", cop(m.got), all ? `cobrado, de ${cop(all)}` : "cobrado este mes"], [pct(m.converted, m.trials), "vio", `${num(m.converted)} de ${num(m.trials)}`, "nuevos de 90 días que ya pagaron"], [pct(m.ready, m.open), "warm", `${num(m.ready)} de ${num(m.open)}`, "con platos en su menú"], [pct(m.renew, clients), "cy", `${num(m.renew)} de ${num(clients)}`, "renuevan este mes"]];
  return <div className="bd-rings">{list.map(([p, g, b, t]) => <div key={t}><svg width="118" height="118" viewBox="0 0 118 118" aria-hidden><circle cx="59" cy="59" r="56" className="o" /><circle cx="59" cy="59" r="44" className="t" />{!!p && <circle cx="59" cy="59" r="44" stroke={`url(#bd-${g})`} strokeWidth="13" strokeDasharray={`${(L * p) / 100} ${L}`} transform="rotate(-90 59 59)" />}<text x="59" y="67" textAnchor="middle">{p == null ? "—" : `${p}%`}</text></svg><b>{b}</b><small>{t}</small></div>)}</div>;
}
const label = (k: string, period: BoardPeriod, long = false) => (period === "today" ? `${Number(k)}:00` : period === "year" ? (long ? new Date(`${k}-15T12:00:00`).toLocaleDateString("es-CO", { month: "long" }) : monthName(k)) : long ? shortDay(k) : period === "week" ? new Date(`${k}T12:00:00`).toLocaleDateString("es-CO", { weekday: "short", day: "numeric" }) : String(Number(k.slice(8))));
function Curve({ d }: { d: Data }) {
  const [box, W] = useWidth(780), [on, setOn] = useState<number | null>(null), list = d.orders, n = list.length, H = 314, L = 46, R = W - 24, B = 280, T = 48;
  const max = Math.max(1, ...list.flatMap((x) => [x.fuera, x.mesa])), raw = max / 4, unit = 10 ** Math.floor(Math.log10(Math.max(1, raw))), step = Math.max(1, ([1, 2, 2.5, 5, 10].find((k) => k * unit >= raw && Number.isInteger(k * unit)) ?? 10) * unit), top = Math.ceil(max / step) * step, lines = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const X = (i: number) => (n === 1 ? (L + R) / 2 : L + (i * (R - L)) / (n - 1)), Y = (v: number) => B - (v / top) * (B - T), dx = n > 1 ? ((R - L) / (n - 1)) * 0.45 : 0;
  const path = (k: "fuera" | "mesa") => list.map((x, i) => (i ? `C${X(i - 1) + dx} ${Y(list[i - 1]![k])} ${X(i) - dx} ${Y(x[k])} ${X(i)} ${Y(x[k])}` : `M${X(0)} ${Y(x[k])}`)).join(""), close = `L${X(n - 1)} ${B}L${X(0)} ${B}Z`;
  const best = (k: "fuera" | "mesa") => list.reduce((b, x, i) => (x[k] > list[b]![k] ? i : b), 0), bf = best("fuera"), bm = best("mesa"), every = Math.max(1, Math.ceil(n / Math.max(3, Math.floor((R - L) / 46)))), total = list.reduce((s, x) => s + x.fuera + x.mesa, 0);
  const marks: [number, "fuera" | "mesa", string][] = []; if (list[bf]!.fuera) marks.push([bf, "fuera", OUT]); if (list[bm]!.mesa && (Math.abs(X(bm) - X(bf)) > 56 || Math.abs(Y(list[bm]!.mesa) - Y(list[bf]!.fuera)) > 46)) marks.push([bm, "mesa", TABLE]);
  const at = on == null ? null : Math.min(on, n - 1), a = at == null ? null : list[at]!;
  return <><div className="bd-curve" ref={box} onPointerLeave={() => setOn(null)} onPointerMove={(e) => { const x = e.clientX - e.currentTarget.getBoundingClientRect().left; setOn(Math.max(0, Math.min(n - 1, n === 1 ? 0 : Math.round(((x - L) / (R - L)) * (n - 1))))); }}>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${num(total)} pedidos en el período`}>{lines.map((g) => <g key={g}><line x1={L} x2={R} y1={Y(g)} y2={Y(g)} className="gr" /><text x={L - 9} y={Y(g) + 4} textAnchor="end">{num(g)}</text></g>)}
      {(["mesa", "fuera"] as const).map((k) => { const c = k === "fuera" ? OUT : TABLE; return <g key={k}>{n > 1 ? <><path d={path(k) + close} fill={`url(#bd-${k === "fuera" ? "a1" : "a2"})`} /><path d={path(k)} fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" /></> : <circle cx={X(0)} cy={Y(list[0]![k])} r="6" fill={c} />}</g>; })}
      {at == null && marks.map(([i, k, c]) => { const x = X(i), y = Y(list[i]![k]), t = num(list[i]![k]), w = 17 + t.length * 8.5, m = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, x)); return <g key={k}><line x1={x} x2={x} y1={y} y2={B} stroke={c} strokeDasharray="3 4" /><circle cx={x} cy={y} r="6" fill={c} stroke="var(--card)" strokeWidth="2" /><rect x={m - w / 2} y={y - 40} width={w} height="24" rx="4" fill="var(--foreground)" /><path d={`M${x - 6} ${y - 17}h12l-6 7Z`} fill="var(--foreground)" /><text x={m} y={y - 23} textAnchor="middle" className="pt">{t}</text></g>; })}
      {a && <g><line x1={X(at!)} x2={X(at!)} y1={T - 10} y2={B} stroke="var(--foreground)" /><circle cx={X(at!)} cy={Y(a.fuera)} r="6" fill={OUT} stroke="var(--card)" strokeWidth="2" /><circle cx={X(at!)} cy={Y(a.mesa)} r="6" fill={TABLE} stroke="var(--card)" strokeWidth="2" /></g>}
      {list.map((x, i) => i % every === 0 && <text key={x.k} x={X(i)} y="304" textAnchor={n > 1 && i === n - 1 ? "end" : "middle"}>{label(x.k, d.period)}</text>)}</svg>
    {a && <div className="bd-tip" style={X(at!) > W / 2 ? { right: W - X(at!) + 12 } : { left: X(at!) + 12 }}><b>{label(a.k, d.period, true)}</b>{num(a.fuera)} domicilio y recoger<br />{num(a.mesa)} en la mesa</div>}</div>
    <details><summary>Ver los números · {many(total, "pedido", "pedidos")}</summary><div><table className="su-table small"><thead><tr><th>{d.period === "today" ? "Hora" : d.period === "year" ? "Mes" : "Día"}</th><th>Domicilio y recoger</th><th>En la mesa</th></tr></thead><tbody>{list.map((x) => <tr key={x.k}><td>{label(x.k, d.period, true)}</td><td>{num(x.fuera)}</td><td>{num(x.mesa)}</td></tr>)}</tbody></table></div></details></>;
}
function Methods({ d }: { d: Data }) {
  const top = d.methods.slice(0, 5), rest = d.methods.slice(5).reduce((s, x) => s + x.n, 0), list = [...top, ...(rest ? [{ method: "otros", n: rest }] : [])], max = Math.max(1, ...list.map((x) => x.n));
  return <>{list.length ? <div>{list.map((x, i) => { const g = METHOD[x.method]; return <div key={x.method} className="bd-rb"><b>{String(i + 1).padStart(2, "0")}</b><div><span>{x.method === "otros" ? "Los demás" : methodName(x.method)}</span><u><i style={{ width: `${(x.n / max) * 100}%`, background: g ? wide(g) : "var(--su-was)" }} /></u></div><strong>{cop(x.n)}</strong></div>; })}</div> : <p className="su-none">No has recibido pagos en este período.</p>}
    <div className="bd-due"><span>Falta por cobrar<small>Mensualidades y renovaciones que vencen antes de fin de mes</small></span><b>{cop(d.month.due)}</b></div></>;
}
const Pin = ({ g, n }: { g: G; n: string }) => <><path d={PIN} fill={`url(#bd-${g})`} style={{ "--g": `url(#bd-${g})` } as CSSProperties} /><circle cy="-36" r="14.5" /><text y="-31" textAnchor="middle" className="pn">{n}</text></>;
function Places({ d }: { d: Data }) {
  const [w, setW] = useState<typeof import("./world") | null>(null), [box, W] = useWidth(700), left = HUES.filter((g) => !Object.values(LAND).includes(g));
  useEffect(() => { void import("./world").then(setW); }, []);
  const list = d.places.filter((p) => p.n || p.money), hue = (c: string, i: number): G => LAND[c] ?? left[i % left.length]!, k = Math.min(1.9, 880 / W) * 0.95;
  if (!list.length) return <p className="su-none">Aquí verás en qué países están tus restaurantes.</p>;
  return <><div className="bd-map" ref={box}><svg width="100%" viewBox="60 20 880 380" role="img" aria-label="Mapa con los países donde hay restaurantes">{w && Object.entries(w.WORLD).map(([c, p]) => c !== "AQ" && <path key={c} d={p} />)}
    {w && [...list].slice(0, 6).map((p, i) => ({ p, i, at: w.CENTERS[p.code] ?? w.DOTS[p.code] })).filter((x) => x.at).sort((a, b) => a.at![1] - b.at![1]).map(({ p, i, at }) => <g key={p.code} className="pin" transform={`translate(${at![0]} ${at![1]}) scale(${k})`}><title>{`${place(p.code)}: ${many(p.n, "restaurante", "restaurantes")}`}</title><Pin g={hue(p.code, i)} n={num(p.n)} /></g>)}</svg></div>
    <div className="bd-lcs">{list.slice(0, 6).map((p, i) => <div key={p.code} className="bd-lc"><svg width="58" height="70" viewBox="-24 -60 48 62" className="pin" aria-hidden><Pin g={hue(p.code, i)} n={num(p.n)} /></svg><u /><b>{country(p.code).name}</b><small>{cop(p.money)}</small></div>)}</div>
    {list.length > 6 && <p className="su-fine">Y {many(list.length - 6, "país más", "países más")}.</p>}</>;
}
function Peaks({ d }: { d: Data }) {
  const [box, W] = useWidth(454), list = d.signups, max = Math.max(1, ...list.map((x) => x.n)), s = W / list.length, r = Math.min(40, s * 0.55), B = 206;
  return <div ref={box}><svg width={W} height="236" viewBox={`0 0 ${W} 236`} role="img" aria-label={list.map((x) => `${monthName(x.m)}: ${x.n}`).join(", ")}><line x1="0" x2={W} y1={B} y2={B} className="gr" />{list.map((x, i) => { const c = s * (i + 0.5), h = (x.n / max) * 168, y = B - h, m = B - Math.min(20, h * 0.4); return <g key={x.m}>{x.n > 0 && <><path d={`M${c - r} ${B}Q${c - r / 4} ${m} ${c} ${y}Q${c + r / 4} ${m} ${c + r} ${B}Z`} fill={`url(#bd-${(["cy", "vio", "pink", "warm", "grn", "vio"] as const)[i]!})`} /><path d={`M${c} ${y}Q${c + r / 4} ${m} ${c + r} ${B}H${c}Z`} opacity=".22" /></>}<text x={c} y={y - 9} textAnchor="middle" className="big">{num(x.n)}</text><text x={c} y="228" textAnchor="middle">{monthName(x.m)}</text></g>; })}</svg></div>;
}
function People({ d: { funnel: f } }: { d: Data }) {
  const list: [string, number, string][] = [["Visitaron la página", f.web, "#F52F9B"], ["Probaron una demo", f.demo, "#B03DF5"], ["Dejaron sus datos", f.leads, "#FF8A00"], ["Ya son clientes", f.clients, "#17B463"]];
  return <div>{list.map(([l, n, c], i) => { const was = i ? list[i - 1]![1] : n, k = !n ? 0 : i ? Math.max(1, Math.min(12, Math.round((12 * n) / Math.max(1, was)))) : 12; return <div key={l} className="bd-pp"><span>{l}</span><div role="img" aria-label={`${k} de cada 12`}>{Array.from({ length: 12 }, (_, j) => <i key={j} style={j < k ? { color: c } : undefined}><svg viewBox="0 0 16 34"><circle cx="8" cy="5" r="4.6" /><path d="M2 12.5a3 3 0 0 1 3-2h6a3 3 0 0 1 3 2v10h-3v11H8.6v-9H7.4v9H5v-11H2Z" /></svg></i>)}</div><b>{num(n)}</b></div>; })}</div>;
}
