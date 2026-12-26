import { useEffect, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getRouteApi } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { toast } from "sonner";
import { control, filterSchema, type ControlInput, type Filter } from "@/lib/control";
import { platformAdmin } from "@/lib/platform.functions";
import { countryName } from "@/lib/visits";

export const PLATFORM = ["platform"] as const;
export const usePlatform = () => { const call = useServerFn(platformAdmin); return useQuery({ queryKey: PLATFORM, queryFn: () => call({ data: { action: "get" } }), refetchInterval: 60_000 }); };
export type Out = Awaited<ReturnType<typeof control>>;
export type Of<K extends Out["kind"]> = Extract<Out, { kind: K }>;
export const useControl = () => useServerFn(control);
/** One question to the server, typed by the kind of answer. */
export function useAsk<K extends Out["kind"]>(kind: K, input: ControlInput, more: Partial<UseQueryOptions<Of<K>>> = {}) {
  const call = useControl();
  return useQuery<Of<K>>({ queryKey: ["control", input], queryFn: async () => { const r = await call({ data: input }); if (r.kind !== kind) throw new Error("No se pudo cargar"); return r as Of<K>; }, placeholderData: keepPreviousData, ...more });
}
export const fail = (e: unknown) => void toast.error(e instanceof Error ? e.message : "No se pudo completar");
export const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return "America/Bogota"; } })();
export const num = (n: number) => n.toLocaleString("es-CO");
export const when = (v: string | number, seconds = false) => new Date(v).toLocaleString("es-CO", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", ...(seconds ? { second: "2-digit" } : {}) });
export const date = (v: string) => (v ? new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
export const place = (c: string) => countryName(c === "--" ? "" : c);
export const ago = (ms: number) => { const m = Math.floor((Date.now() - ms) / 60_000); return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : `hace ${Math.floor(m / 1440)} d`; };

const api = getRouteApi("/superadmin");
/** What is chosen lives in the address, so the map and the log always look at the same thing. */
export function useFilter() {
  const s = api.useSearch(), nav = api.useNavigate();
  const { tab: _t, ref: _r, ver: _v, src: _s, rep: _p, ...raw } = s, f: Filter = filterSchema.parse({ ...raw, tz: TZ });
  const set = (p: Partial<typeof s>) => void nav({ search: (old) => clean({ ...old, page: undefined, ...p }), replace: true, resetScroll: false });
  const go = (p: Partial<typeof s>) => { void nav({ search: (old) => clean({ ...old, page: undefined, ...p }) }); scrollTo({ top: 0, behavior: "instant" }); };
  const clear = () => void nav({ search: { tab: s.tab, ver: s.ver, src: s.src, rep: s.rep }, replace: true, resetScroll: false });
  const used = Object.keys(raw).some((k) => k !== "page" && k !== "days" && raw[k as keyof typeof raw] !== undefined && raw[k as keyof typeof raw] !== "");
  return { f, s, set, go, clear, used };
}
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== false)) as T;

const DAYS: [Filter["days"], string][] = [[1, "Hoy"], [7, "7 días"], [30, "30 días"], [90, "90 días"], [365, "1 año"], [0, "Fechas"]];
export function Period() {
  const { f, set } = useFilter();
  return <><label className="su-f"><span>Periodo</span><select className="adm-field" value={f.days} onChange={(e) => set({ days: Number(e.target.value) as Filter["days"] })}>{DAYS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
    {f.days === 0 && <><label className="su-f"><span>Desde</span><input type="date" className="adm-field" value={f.from ?? ""} onChange={(e) => set({ from: e.target.value || undefined })} /></label><label className="su-f"><span>Hasta</span><input type="date" className="adm-field" value={f.to ?? ""} onChange={(e) => set({ to: e.target.value || undefined })} /></label></>}</>;
}
export function PlaceFilters() {
  const { f, set } = useFilter(), list = usePlatform().data?.restaurants ?? [];
  return <label className="su-f"><span>Restaurante</span><select className="adm-field" value={f.slug} onChange={(e) => set({ slug: e.target.value })}><option value="">Todos</option>{list.filter((r) => !r.demo).map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}</select></label>;
}
/** Text search that waits for the person to stop typing. */
export function Find({ value, onChange, hint, label = "Buscar" }: { value: string; onChange: (v: string) => void; hint: string; label?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  useEffect(() => { if (v === value) return; const t = setTimeout(() => onChange(v), 450); return () => clearTimeout(t); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return <label className="su-f grow"><span>{label}</span><input className="adm-field" type="search" maxLength={80} value={v} placeholder={hint} onChange={(e) => setV(e.target.value)} /></label>;
}
export function Chips() {
  const { f, set, clear, used } = useFilter(), list = usePlatform().data?.restaurants ?? [];
  if (!used) return null;
  const chip = (on: unknown, text: string, off: Parameters<typeof set>[0]) => !!on && <button type="button" onClick={() => set(off)} aria-label={`Quitar ${text}`}>{text} <X size={13} /></button>;
  return <div className="su-chips">{chip(f.country, place(f.country), { country: "" })}{chip(f.slug, list.find((r) => r.slug === f.slug)?.name ?? f.slug, { slug: "" })}{chip(f.op, "Una sola operación", { op: "" })}{chip(f.alerts, "Solo alertas", { alerts: false })}{chip(f.text, `«${f.text}»`, { text: "" })}<button type="button" className="all" onClick={clear}>Limpiar todo</button></div>;
}
export function Card({ title, note, children, end, className = "" }: { title: string; note?: string; children: ReactNode; end?: ReactNode; className?: string }) {
  return <section className={`su-card ${className}`}><header><div><h2>{title}</h2>{note && <p>{note}</p>}</div>{end}</header>{children}</section>;
}
export const Stats = ({ list }: { list: { n: ReactNode; label: string; note?: ReactNode; tone?: "bad" | undefined; onClick?: (() => void) | undefined }[] }) => <div className="pf-stats">{list.map((x) => x.onClick
  ? <button key={x.label} type="button" className={x.tone ?? ""} onClick={x.onClick}><b>{x.n}</b><span>{x.label}</span>{x.note && <small>{x.note}</small>}</button> : <div key={x.label} className={x.tone ?? ""}><b>{x.n}</b><span>{x.label}</span>{x.note && <small>{x.note}</small>}</div>)}</div>;
export const Change = ({ now, was }: { now: number; was: number }) => { if (!was) return <>Sin datos anteriores</>; const p = Math.round(((now - was) / was) * 100); return <span className={p < 0 ? "su-down" : p > 0 ? "su-up" : ""}>{p > 0 ? "▲" : p < 0 ? "▼" : "="} {Math.abs(p)} % frente al periodo anterior</span>; };
/** Ranking with a bar per row. */
export function Rank({ list, empty = "Todavía no hay datos en este periodo.", onPick, show = num }: { show?: (n: number) => string; list: { name: string; n: number; key?: string }[]; empty?: string; onPick?: (key: string) => void }) {
  const max = Math.max(1, ...list.map((x) => x.n)), all = list.reduce((s, x) => s + x.n, 0);
  if (!list.length) return <p className="su-none">{empty}</p>;
  return <ul className="su-rank">{list.map((x) => { const body = <><span>{x.name || "Sin dato"}</span><b>{show(x.n)}</b><i aria-hidden><u style={{ width: `${(x.n / max) * 100}%` }} /></i><em>{Math.round((x.n / all) * 100)} %</em></>; return <li key={x.key ?? x.name}>{onPick ? <button type="button" onClick={() => onPick(x.key ?? x.name)}>{body}</button> : <div>{body}</div>}</li>; })}</ul>;
}
/** Columns over time, with the exact value on top when pointing at one and the same data as a table. */
export function Columns({ data, unit, height = 150, show = num }: { data: { label: string; n: number; tip?: string }[]; unit: string; height?: number; show?: (n: number) => string }) {
  const [at, setAt] = useState<number | null>(null), max = Math.max(1, ...data.map((d) => d.n)), total = data.reduce((s, d) => s + d.n, 0), d = at == null ? null : data[at];
  return <div className="su-cols"><p aria-live="polite">{d ? <><b>{d.label}: {show(d.n)}</b> {d.tip ?? unit}</> : <><b>{show(total)}</b> {unit} en total · máximo {show(max === 1 && !total ? 0 : max)}</>}</p>
    <div className="plot" style={{ height }} onPointerLeave={() => setAt(null)} role="img" aria-label={`${unit}: ${show(total)} en total`}>{data.map((x, i) => <span key={x.label} className={at === i ? "on" : ""} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}><i style={{ height: `${x.n ? Math.max(2, (x.n / max) * 100) : 0}%` }} /></span>)}</div>
    <div className="axis" aria-hidden><span>{data[0]?.label}</span><span>{data[Math.floor(data.length / 2)]?.label}</span><span>{data[data.length - 1]?.label}</span></div>
    <details><summary>Ver como tabla</summary><div className="su-scroll"><table className="su-table small"><tbody>{data.map((x) => <tr key={x.label}><td>{x.label}</td><td>{show(x.n)}</td>{x.tip && <td>{x.tip}</td>}</tr>)}</tbody></table></div></details></div>;
}
export function Pager({ total, size, page, onPage }: { total: number; size: number; page: number; onPage: (n: number) => void }) {
  const pages = Math.ceil(total / size); if (pages < 2) return null;
  return <div className="su-pager"><button type="button" className="btn-ghost sm" disabled={!page} onClick={() => onPage(page - 1)}><ChevronLeft size={16} /> Anterior</button><span>Página {page + 1} de {num(pages)}</span><button type="button" className="btn-ghost sm" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Siguiente <ChevronRight size={16} /></button></div>;
}
export function Export({ what }: { what: "log" | "visits" }) {
  const call = useControl(), { f } = useFilter(), [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { const r = await call({ data: { action: "export", what, f } }); if (r.kind !== "export") return; const a = document.createElement("a"), url = URL.createObjectURL(new Blob([r.csv], { type: "text/csv;charset=utf-8" })); a.href = url; a.download = `${what === "log" ? "bitacora" : "visitas"}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); toast.success("Archivo listo. Se abre con Excel."); } catch (e) { fail(e); } finally { setBusy(false); } };
  return <button type="button" className="btn-ghost sm" disabled={busy} onClick={() => void run()}><Download size={16} /> {busy ? "Preparando…" : "Exportar a Excel"}</button>;
}
export const Loading = ({ error }: { error: boolean }) => <p className="su-none" role="status">{error ? "No se pudo cargar. Revisa tu conexión." : "Cargando…"}</p>;
