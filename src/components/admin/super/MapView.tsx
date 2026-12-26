import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, History, Radio, Store, UsersRound } from "lucide-react";
import { KIND_NAME, type VisitKind } from "@/lib/visits";
import { ago, Card, Change, Chips, Columns, Find, Loading, num, Period, place, PlaceFilters, Rank, shortDay, Stats, useAsk, useFilter } from "./shared";

type World = typeof import("./world");
export const VIEWS = ["ahora", "restaurantes", "visitas", "equipo"] as const;
type View = (typeof VIEWS)[number];
const VIEW: Record<View, [string, typeof Eye, string]> = {
  ahora: ["Viendo ahora", Eye, "Personas con una página abierta en este momento."], restaurantes: ["Restaurantes conectados", Store, "Restaurantes con alguien de su equipo en el panel ahora."],
  visitas: ["Visitas", UsersRound, "De dónde llegó la audiencia en el periodo que elijas."], equipo: ["Actividad del equipo", History, "Dónde se hicieron los cambios que guarda la bitácora."],
};
const AREA: Record<string, [string, string]> = { mundo: ["Mundo", "0 0 960 470"], latam: ["Latinoamérica", "165 165 250 270"], europa: ["España y Europa", "425 60 170 120"] };

export function MapView() {
  const { f, s, set, go } = useFilter(), view: View = s.ver ?? "ahora", now = view === "ahora" || view === "restaurantes";
  const live = useAsk("live", { action: "live" }, { refetchInterval: 5000 });
  const traffic = useAsk("traffic", { action: "traffic", f }, { enabled: view === "visitas", refetchInterval: 30_000 });
  const team = useAsk("team", { action: "team", f }, { enabled: view === "equipo", refetchInterval: 30_000 });
  const okC = (c: string) => !f.country || (f.country === "--" ? !c : c === f.country), t = f.text.toLowerCase();
  const people = (live.data?.people ?? []).filter((p) => (!f.kind || p.kind === f.kind) && (!f.slug || p.slug === f.slug) && (!t || `${p.name} ${p.city} ${p.device} ${p.source} ${p.path} ${p.ip}`.toLowerCase().includes(t)));
  const rests = (live.data?.restaurants ?? []).filter((r) => (!f.slug || r.slug === f.slug) && (!t || r.name.toLowerCase().includes(t)));
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    if (now) for (const x of view === "ahora" ? people : rests) m.set(x.country, (m.get(x.country) ?? 0) + 1);
    else for (const x of (view === "visitas" ? traffic.data?.countries : team.data?.countries) ?? []) m.set(x.code, x.n);
    return m;
  }, [now, view, people, rests, traffic.data, team.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownPeople = people.filter((p) => okC(p.country)), shownRests = rests.filter((r) => okC(r.country)), noun = view === "ahora" ? "personas" : view === "restaurantes" ? "restaurantes" : view === "visitas" ? "visitas" : "cambios";
  const pick = (c: string) => set({ country: f.country === c ? "" : c }), v = traffic.data, w = team.data;
  return <>
    <div className="su-seg" role="group" aria-label="Qué ver en el mapa">{VIEWS.map((k) => { const [label, I] = VIEW[k]; return <button key={k} type="button" aria-pressed={view === k} className={view === k ? "on" : ""} onClick={() => set({ ver: k })}><I size={17} /> {label}{k === "ahora" && <b>{live.data?.total ?? 0}</b>}{k === "restaurantes" && <b>{live.data?.restaurants.length ?? 0}</b>}</button>; })}</div>
    <div className="su-filters">{!now && <Period />}{view !== "equipo" && view !== "restaurantes" && <label className="su-f"><span>Página</span><select className="adm-field" value={f.kind} onChange={(e) => set({ kind: e.target.value as VisitKind })}><option value="">Todas</option>{(["web", "menu", "demo"] as const).map((k) => <option key={k} value={k}>{KIND_NAME[k]}</option>)}</select></label>}<PlaceFilters /><Find value={f.text} onChange={(text) => set({ text })} hint="Ciudad, equipo, IP o sitio de origen" /></div>
    <Chips />
    <div className="su-map-grid">
      <Card title={VIEW[view][0]} note={VIEW[view][2]} end={now ? <span className={`su-live ${live.isError ? "off" : ""}`}><Radio size={15} /> {live.isError ? "Sin conexión" : "En vivo"}</span> : undefined}><WorldMap counts={counts} picked={f.country} onPick={pick} dots={now} noun={noun} /></Card>
      <Card title="Por país" note="Toca un país para filtrar el mapa y la bitácora."><Rank list={[...counts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c, n]) => ({ key: c || "--", name: place(c), n }))} onPick={pick} empty={now ? "Nadie conectado en este momento." : undefined!} /></Card>
    </div>
    {view === "ahora" && <Card title={`${num(shownPeople.length)} viendo ahora`} end={<button type="button" className="btn-ghost sm" onClick={() => go({ tab: "bitacora", src: "visitas" })}>Ver visitas en la bitácora</button>}>
      {!shownPeople.length ? <p className="su-none">Cuando alguien abra la web o una carta, aparece aquí al instante.</p> : <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Dónde está</th><th>IP</th><th>Qué ve</th><th>Equipo</th><th>Llegó desde</th><th>Tiempo</th></tr></thead><tbody>{shownPeople.slice(0, 100).map((p, i) => <tr key={i}><td data-l="Dónde está">{place(p.country)}<small>{p.city}</small></td><td data-l="IP"><code>{p.ip || "—"}</code></td><td data-l="Qué ve">{p.name || KIND_NAME[p.kind]}<small>{p.path}</small></td><td data-l="Equipo">{p.device || p.form}<small>{p.browser}</small></td><td data-l="Llegó desde">{p.source}</td><td data-l="Tiempo">{ago(p.since)}</td></tr>)}</tbody></table></div>}</Card>}
    {view === "restaurantes" && <Card title={`${num(shownRests.length)} restaurantes conectados`} end={<button type="button" className="btn-ghost sm" onClick={() => go({ tab: "bitacora", src: "cambios" })}>Ver cambios en la bitácora</button>}>
      {!shownRests.length ? <p className="su-none">Ningún equipo tiene su panel abierto en este momento.</p> : <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Restaurante</th><th>País</th><th>Quién está en el panel</th></tr></thead><tbody>{shownRests.map((r) => <tr key={r.slug}><td data-l="Restaurante"><button type="button" className="su-link" onClick={() => go({ tab: "bitacora", src: "cambios", slug: r.slug })}>{r.name}</button><small>{r.slug}</small></td><td data-l="País">{place(r.country)}</td><td data-l="En el panel">{r.people.map((p, i) => <span key={i} className="block">{p.who || "Equipo"} · {p.device} · {ago(p.since)}{p.ip && <> · <code>{p.ip}</code></>}</span>)}</td></tr>)}</tbody></table></div>}</Card>}
    {view === "visitas" && (!v ? <Loading error={traffic.isError} /> : <>
      <Stats list={[{ n: num(v.visits), label: "visitas", note: <Change now={v.visits} was={v.prev.visits} /> }, { n: num(v.people), label: "personas (contadas por día)", note: <Change now={v.people} was={v.prev.people} /> }, { n: v.visits ? (v.pages / v.visits).toFixed(1).replace(".", ",") : "0", label: "páginas por visita" }, { n: v.seconds < 60 ? `${v.seconds} s` : `${Math.floor(v.seconds / 60)} min ${v.seconds % 60} s`, label: "tiempo promedio" }, { n: `${v.bounce} %`, label: "ven una sola página" }]} />
      <Card title="Visitas por día" end={<button type="button" className="btn-ghost sm" onClick={() => go({ tab: "bitacora", src: "visitas" })}>Ver una por una</button>}><Columns unit="visitas" data={v.days.map((d) => ({ label: shortDay(d.day), n: d.web + d.menu + d.demo, tip: `visitas · web ${d.web} · cartas ${d.menu} · demos ${d.demo}` }))} /></Card>
      <div className="su-three"><Card title="De dónde llegan"><Rank list={v.sources} onPick={(text) => set({ text })} /></Card><Card title="Con qué equipo"><Rank list={v.devices} onPick={(x) => set({ text: x.split(" · ")[0] ?? x })} /></Card><Card title="Navegador"><Rank list={v.browsers} onPick={(text) => set({ text })} /></Card><Card title="Tamaño de pantalla" note="Sirve para saber en qué medidas revisar el diseño."><Rank list={v.screens} /></Card><Card title="Página de entrada"><Rank list={v.pages10} /></Card><Card title="Cartas más vistas"><Rank list={v.places.map((p) => ({ key: p.slug, name: p.name, n: p.n }))} onPick={(slug) => set({ slug })} /></Card></div>
      <Card title="A qué hora entran" note="Hora de tu computador."><Columns height={110} unit="visitas" data={v.hours.map((n, h) => ({ label: `${h}:00`, n }))} /></Card></>)}
    {view === "equipo" && (!w ? <Loading error={team.isError} /> : <>
      <Stats list={[{ n: num(w.total), label: "registros" }, { n: num(w.users), label: "personas" }, { n: num(w.places.length), label: "restaurantes con actividad" }]} />
      <Card title="Actividad por día" end={<button type="button" className="btn-ghost sm" onClick={() => go({ tab: "bitacora", src: "cambios" })}>Ver en la bitácora</button>}><Columns unit="registros" data={w.days.map((d) => ({ label: shortDay(d.day), n: d.n }))} /></Card>
      <div className="su-three"><Card title="Qué hacen más"><Rank list={w.actions} /></Card><Card title="Con qué equipo trabajan"><Rank list={w.devices} onPick={(x) => set({ text: x.split(" · ")[0] ?? x })} /></Card><Card title="Restaurantes más activos"><Rank list={w.places.map((p) => ({ key: p.slug, name: p.name, n: p.n }))} onPick={(slug) => set({ slug })} /></Card></div></>)}
  </>;
}

/** Countries shaded by amount; live views also show a pulsing dot with the number. */
function WorldMap({ counts, picked, onPick, dots, noun }: { counts: Map<string, number>; picked: string; onPick: (c: string) => void; dots: boolean; noun: string }) {
  const [w, setW] = useState<World | null>(null), [area, setArea] = useState("mundo"), [tip, setTip] = useState<{ c: string; x: number; y: number } | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; void import("./world").then((m) => { if (on) setW(m); }); return () => { on = false; }; }, []);
  const max = Math.max(1, ...[...counts].filter(([c]) => c).map(([, n]) => n)), step = (n: number) => (n ? Math.min(5, Math.max(1, Math.ceil((Math.log(n + 1) / Math.log(max + 1)) * 5))) : 0);
  const point = (c: string) => (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); setTip({ c, x: Math.min(r.width - 90, Math.max(90, e.clientX - r.left)), y: e.clientY - r.top }); };
  const small = innerWidth < 700 ? 1.9 : 1, zoom = (Number(AREA[area]![1].split(" ")[2]) / 960) * small, lost = counts.get("") ?? 0;
  return <div className="su-map" ref={box} onPointerLeave={() => setTip(null)}>
    <div className="su-zoom">{Object.entries(AREA).map(([k, [l]]) => <button key={k} type="button" aria-pressed={area === k} className={area === k ? "on" : ""} onClick={() => setArea(k)}>{l}</button>)}</div>
    <svg viewBox={AREA[area]![1]} role="img" aria-label={`Mapa: ${[...counts].slice(0, 5).map(([c, n]) => `${place(c)} ${n}`).join(", ") || "sin datos"}`}>
      {w && Object.entries(w.WORLD).map(([c, d]) => { const n = counts.get(c) ?? 0, real = !c.startsWith("_"); return <path key={c} d={d} className={`c${step(n)} ${picked === c ? "on" : ""}`} strokeWidth={(0.6 * zoom) / small} {...(real ? { onPointerMove: point(c), onClick: () => onPick(c) } : {})} />; })}
      {w && [...counts].filter(([c, n]) => c && n && (dots || w.DOTS[c]) && (w.CENTERS[c] ?? w.DOTS[c])).map(([c, n]) => { const [x, y] = (w.CENTERS[c] ?? w.DOTS[c])!, r = (9 + Math.min(9, Math.sqrt(n) * 1.6)) * Math.max(0.32 * small, zoom); return <g key={c} className="dot" onPointerMove={point(c)} onClick={() => onPick(c)}><circle cx={x} cy={y} r={r} className="ring" /><circle cx={x} cy={y} r={r} strokeWidth={2 * zoom} /><text x={x} y={y} fontSize={r * 1.05} dy=".36em">{n > 999 ? `${Math.round(n / 1000)}k` : n}</text></g>; })}
    </svg>
    {tip && <div className="su-tip" style={{ left: tip.x, top: tip.y }}><b>{place(tip.c)}</b>{num(counts.get(tip.c) ?? 0)} {noun}</div>}
    <div className="su-scale" aria-hidden><span>Menos</span>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={`c${n}`} />)}<span>Más</span>{lost > 0 && <em>{num(lost)} sin país identificado</em>}</div>
  </div>;
}
