import { useState } from "react";
import { Download, Printer } from "lucide-react";
import type { Currency } from "@/lib/country";
import { download } from "@/lib/csv";
import { money } from "@/lib/money";
import { REPORTS, type Cell, type Col, type ReportId } from "@/lib/reports";
import { Area, Prisms } from "@/components/admin/charts";
import { fillDates } from "@/lib/hues";
import { Card, date, Loading, num, Period, Rank, shortDay, Stats, TZ, useAsk, useFilter } from "./shared";

const IDS = Object.keys(REPORTS) as ReportId[], dec = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });
const show = (v: Cell, type: Col["type"]): string => (v == null || v === "" ? "—" : Array.isArray(v) ? money(v[0], v[1] as Currency) : type === "date" ? date(new Date(String(v).length === 10 ? `${v}T12:00:00` : String(v)).toLocaleDateString("sv-SE", { timeZone: TZ })) : typeof v === "number" ? `${dec(v)}${type === "pct" ? " %" : ""}` : v);
/** For Excel: numbers as numbers, with the currency in its own column. */
const raw = (v: Cell, type: Col["type"]): unknown[] => (type === "money" ? (Array.isArray(v) ? [v[0] / (v[1] === "COP" ? 1 : 100), v[1]] : ["", ""]) : [v == null ? "" : type === "date" ? String(v).slice(0, 10) : v]);
const ROWS = 100, brief = (n: number) => new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const dates = (l: { label: string }[]) => l.length > 0 && l.every((x) => /^\d{4}-\d{2}(-\d{2})?$/.test(x.label));
/** Money over time: solid columns for a few dates, a curve for many. */
function Over({ list, from, to, what, show: say }: { list: { label: string; n: number }[]; from: string; to: string; what: string; show: (n: number) => string }) {
  const all = fillDates(list.map((x) => ({ k: x.label, v: x.n })), 0, from, to), name = (k: string) => (k.length === 7 ? new Date(`${k}-15T12:00:00`).toLocaleDateString("es-CO", { month: "short", year: "2-digit" }) : shortDay(k));
  return all.length <= 12 ? <Prisms show={(n) => `$${brief(n)}`} list={all.map((x) => ({ key: x.k, label: name(x.k), n: x.v, tip: `${name(x.k)}: ${say(x.v)}` }))} /> : <Area what={what} head={all[0]!.k.length === 7 ? "Mes" : "Día"} labels={all.map((x) => name(x.k))} show={say} short={(n) => `$${brief(n)}`} lines={[{ name: what, hue: "vio", values: all.map((x) => x.v) }]} />;
}
export function Reports() {
  const { f, s, set } = useFilter(), id: ReportId = s.rep && s.rep in REPORTS ? s.rep : "ingresos", [, note, dated] = REPORTS[id], q = useAsk("report", { action: "report", id, f: { days: f.days, from: f.from, to: f.to, tz: f.tz } }), d = q.data;
  const [text, setText] = useState(""), [all, setAll] = useState(false), n = text.trim().toLowerCase(), rows = (d?.rows ?? []).filter((r) => !n || r.some((c) => typeof c === "string" && c.toLowerCase().includes(n)));
  const file = () => { if (d) download(`menuyapp-${id}-${d.to}.csv`, [d.cols.flatMap((c) => (c.type === "money" ? [c.label, "Moneda"] : [c.label])), ...rows.map((r) => r.flatMap((v, i) => raw(v, d.cols[i]!.type)))]); };
  return <>
    <div className="su-seg" role="group" aria-label="Qué reporte ver">{IDS.map((k) => <button key={k} type="button" aria-pressed={k === id} className={k === id ? "on" : ""} onClick={() => { setAll(false); setText(""); set({ rep: k }); }}>{REPORTS[k][0]}</button>)}</div>
    <div className="su-filters">{dated && <Period />}<label className="su-f grow"><span>Buscar</span><input className="adm-field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Cualquier texto de la tabla" /></label><button type="button" className="btn-ghost sm" disabled={!d?.rows.length} onClick={file}><Download size={16} /> Excel</button><button type="button" className="btn-ghost sm" disabled={!d} onClick={() => { setAll(true); setTimeout(() => print(), 120); }}><Printer size={16} /> Imprimir o PDF</button></div>
    <p className="su-lead">{note}{dated && d && ` Del ${date(d.from)} al ${date(d.to)}.`}</p>
    {!d || q.isPlaceholderData ? <Loading error={q.isError} /> : <>
      <Stats list={d.cards.map((c, i) => ({ n: show(c.value, c.type), label: d.cards.findIndex((x) => x.label === c.label) === i ? c.label : `${c.label} (${Array.isArray(c.value) ? c.value[1] : i})`, note: c.note, tone: c.bad ? "bad" as const : undefined }))} />
      {d.bars && dates(d.bars.list) && <Card title={d.bars.title}><Over list={d.bars.list} from={d.from} to={d.to} what={d.bars.unit} show={d.bars.money ? (x) => money(x, "COP") : num} /></Card>}
      {d.bars && !dates(d.bars.list) && d.bars.list.length > 0 && <Card title={d.bars.title}><Rank list={d.bars.list.slice(-20).map((x) => ({ name: x.label, n: x.n }))} show={d.bars.money ? (x) => money(x, "COP") : num} /></Card>}
      <Card title={`${num(rows.length)} ${rows.length === 1 ? "fila" : "filas"}`} {...(d.note ? { note: d.note } : {})}>{!rows.length ? <p className="su-none">{id === "riesgo" ? "Ningún restaurante necesita atención hoy." : "No hay datos en este periodo."}</p> : <><div className="su-scroll"><table className="su-table cards"><thead><tr>{d.cols.map((c) => <th key={c.label} className={c.type === "text" || c.type === "date" ? "" : "n"}>{c.label}</th>)}</tr></thead><tbody>{rows.slice(0, all ? undefined : ROWS).map((r, i) => <tr key={i}>{r.map((v, k) => { const c = d.cols[k]!; return <td key={c.label} data-l={c.label} className={c.type === "text" || c.type === "date" ? "" : "n"}>{k === 0 && c.type === "text" ? <b>{show(v, c.type)}</b> : show(v, c.type)}</td>; })}</tr>)}</tbody></table></div>{!all && rows.length > ROWS && <button type="button" className="btn-ghost sm w-fit" onClick={() => setAll(true)}>Ver las {num(rows.length)} filas</button>}</>}</Card></>}
  </>;
}
