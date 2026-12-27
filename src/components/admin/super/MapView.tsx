import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, History, Radio, Store, UsersRound } from "lucide-react";
import { Area, Key, Pin } from "@/components/admin/charts";
import { flat, hueAt, type Hue } from "@/lib/hues";
import { KIND_NAME, type VisitKind } from "@/lib/visits";
import { ago, Card, Change, Chips, Find, Loading, num, Period, place, PlaceFilters, Rank, shortDay, Stats, useAsk, useFilter } from "./shared";

const HOURS = Array.from({ length: 24 }, (_, h) => `${h}:00`), byDay = (d: { day: string }[]) => d.map((x) => shortDay(x.day));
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
  const order = [...counts].filter(([c]) => c).sort((a, b) => b[1] - a[1]).map(([c]) => c), hue = (c: string): Hue => (c && c !== "--" ? hueAt(order.indexOf(c)) : "gray");
  const shownPeople = people.filter((p) => okC(p.country)), shownRests = rests.filter((r) => okC(r.country)), noun = view === "ahora" ? "personas" : view === "restaurantes" ? "restaurantes" : view === "visitas" ? "visitas" : "cambios";
  const pick = (c: string) => set({ country: f.country === c ? "" : c }), v = traffic.data, w = team.data;
  return <>
    <div className="su-seg" role="group" aria-label="Qué ver en el mapa">{VIEWS.map((k) => { const [label, I] = VIEW[k]; return <button key={k} type="button" aria-pressed={view === k} className={view === k ? "on" : ""} onClick={() => set({ ver: k })}><I size={17} /> {label}{k === "ahora" && <b>{live.data?.total ?? 0}</b>}{k === "restaurantes" && <b>{live.data?.restaurants.length ?? 0}</b>}</button>; })}</div>
    <div className="su-filters">{!now && <Period />}{view !== "equipo" && view !== "restaurantes" && <label className="su-f"><span>Página</span><select className="adm-field" value={f.kind} onChange={(e) => set({ kind: e.target.value as VisitKind })}><option value="">Todas</option>{(["web", "menu", "demo"] as const).map((k) => <option key={k} value={k}>{KIND_NAME[k]}</option>)}</select></label>}<PlaceFilters /><Find value={f.text} onChange={(text) => set({ text })} hint="Ciudad, equipo, IP o sitio de origen" /></div>
    <Chips />
    <div className="su-map-grid">
      <Card title={VIEW[view][0]} note={VIEW[view][2]} end={now ? <span className={`su-live ${live.isError ? "off" : ""}`}><Radio size={15} /> {live.isError ? "Sin conexión" : "En vivo"}</span> : undefined}><WorldMap counts={counts} picked={f.country} onPick={pick} live={now} noun={noun} hue={hue} /></Card>
      <Card title="Por país" note="Toca un país para filtrar el mapa y la bitácora."><Rank list={[...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, n]) => ({ key: c || "--", name: place(c), n, hue: hue(c) }))} onPick={pick} empty={now ? "Nadie conectado en este momento." : undefined!} /></Card>
    </div>
    {view === "ahora" && <Card title={`${num(shownPeople.length)} viendo ahora`} end={<button type="button" className="btn-ghost sm" onClick={() => go({ tab: "bitacora", src: "visitas" })}>Ver visitas en la bitácora</button>}>
      {!shownPeople.length ? <p className="su-none">Cuando alguien abra la web o una carta, aparece aquí al instante.</p> : <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Dónde está</th><th>IP</th><th>Qué ve</th><th>Equipo</th><th>Llegó desde</th><th>Tiempo</th></tr></thead><tbody>{shownPeople.slice(0, 100).map((p, i) => <tr key={i}><td data-l="Dónde está">{place(p.country)}<small>{p.city}</small></td><td data-l="IP"><code>{p.ip || "—"}</code></td><td data-l="Qué ve">{p.name || KIND_NAME[p.kind]}<small>{p.path}</small></td><td data-l="Equipo">{p.device || p.form}<small>{p.browser}</small></td><td data-l="Llegó desde">{p.source}</td><td data-l="Tiempo">{ago(p.since)}</td></tr>)}</tbody></table></div>}</Card>}
    {view === "restaurantes" && <Card title={`${num(shownRests.length)} restaurantes conectados`} end={<button type="button" className="btn-ghost sm" onClick={() => go({ tab: "bitacora", src: "cambios" })}>Ver cambios en la bitácora</button>}>
      {!shownRests.length ? <p className="su-none">Ningún equipo tiene su panel abierto en este momento.</p> : <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Restaurante</th><th>País</th><th>Quién está en el panel</th></tr></thead><tbody>{shownRests.map((r) => <tr key={r.slug}><td data-l="Restaurante"><button type="button" className="su-link" onClick={() => go({ tab: "bitacora", src: "cambios", slug: r.slug })}>{r.name}</button><small>{r.slug}</small></td><td data-l="País">{place(r.country)}</td><td data-l="En el panel">{r.people.map((p, i) => <span key={i} className="block">{p.who || "Equipo"} · {p.device} · {ago(p.since)}{p.ip && <> · <code>{p.ip}</code></>}</span>)}</td></tr>)}</tbody></table></div>}</Card>}
    {view === "visitas" && (!v ? <Loading error={traffic.isError} /> : <>
      <Stats list={[{ n: num(v.visits), label: "visitas", note: <Change now={v.visits} was={v.prev.visits} /> }, { n: num(v.people), label: "personas (contadas por día)", note: <Change now={v.people} was={v.prev.people} /> }, { n: v.visits ? (v.pages / v.visits).toFixed(1).replace(".", ",") : "0", label: "páginas por visita" }, { n: v.seconds < 60 ? `${v.seconds} s` : `${Math.floor(v.seconds / 60)} min ${v.seconds % 60} s`, label: "tiempo promedio" }, { n: `${v.bounce} %`, label: "ven una sola página" }]} />
      <Card title="Visitas por día" end={<button type="button" className="btn-ghost sm" onClick={() => go({ tab: "bitacora", src: "visitas" })}>Ver una por una</button>}><Key list={[["Página de ventas", "vio"], ["Cartas de restaurantes", "cy"], ["Demos", "warm"]]} /><Area what="visitas" labels={byDay(v.days)} lines={[{ name: "página de ventas", hue: "vio", values: v.days.map((d) => d.web) }, { name: "cartas", hue: "cy", values: v.days.map((d) => d.menu) }, { name: "demos", hue: "warm", values: v.days.map((d) => d.demo) }]} /></Card>
      <div className="su-three"><Card title="De dónde llegan"><Rank list={v.sources} onPick={(text) => set({ text })} /></Card><Card title="Con qué equipo"><Rank list={v.devices} onPick={(x) => set({ text: x.split(" · ")[0] ?? x })} /></Card><Card title="Navegador"><Rank list={v.browsers} onPick={(text) => set({ text })} /></Card><Card title="Tamaño de pantalla" note="Sirve para saber en qué medidas revisar el diseño."><Rank list={v.screens} /></Card><Card title="Página de entrada"><Rank list={v.pages10} /></Card><Card title="Cartas más vistas"><Rank list={v.places.map((p) => ({ key: p.slug, name: p.name, n: p.n }))} onPick={(slug) => set({ slug })} /></Card></div>
      <Card title="A qué hora entran" note="Hora de tu computador."><Area height={230} what="visitas" head="Hora" labels={HOURS} lines={[{ name: "visitas", hue: "pink", values: v.hours }]} /></Card></>)}
    {view === "equipo" && (!w ? <Loading error={team.isError} /> : <>
      <Stats list={[{ n: num(w.total), label: "registros" }, { n: num(w.users), label: "personas" }, { n: num(w.places.length), label: "restaurantes con actividad" }]} />
      <Card title="Actividad por día" end={<button type="button" className="btn-ghost sm" onClick={() => go({ tab: "bitacora", src: "cambios" })}>Ver en la bitácora</button>}><Area height={260} what="registros" labels={byDay(w.days)} lines={[{ name: "registros", hue: "grn", values: w.days.map((d) => d.n) }]} /></Card>
      <div className="su-three"><Card title="Qué hacen más"><Rank list={w.actions} /></Card><Card title="Con qué equipo trabajan"><Rank list={w.devices} onPick={(x) => set({ text: x.split(" · ")[0] ?? x })} /></Card><Card title="Restaurantes más activos"><Rank list={w.places.map((p) => ({ key: p.slug, name: p.name, n: p.n }))} onPick={(slug) => set({ slug })} /></Card></div></>)}
  </>;
}

/** Each country with people wears its colour, the same as in the list, and a pin with the number. */
function WorldMap({ counts, picked, onPick, live, noun, hue }: { counts: Map<string, number>; picked: string; onPick: (c: string) => void; live: boolean; noun: string; hue: (c: string) => Hue }) {
  const [w, setW] = useState<World | null>(null), [area, setArea] = useState("mundo"), [tip, setTip] = useState<{ c: string; x: number; y: number } | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; void import("./world").then((m) => { if (on) setW(m); }); return () => { on = false; }; }, []);
  const point = (c: string) => (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); setTip({ c, x: Math.min(r.width - 90, Math.max(90, e.clientX - r.left)), y: e.clientY - r.top }); };
  const small = innerWidth < 700 ? 1.9 : 1, zoom = (Number(AREA[area]![1].split(" ")[2]) / 960) * small, lost = counts.get("") ?? 0;
  return <div className="su-map" ref={box} onPointerLeave={() => setTip(null)}>
    <div className="su-zoom">{Object.entries(AREA).map(([k, [l]]) => <button key={k} type="button" aria-pressed={area === k} className={area === k ? "on" : ""} onClick={() => setArea(k)}>{l}</button>)}</div>
    <svg viewBox={AREA[area]![1]} role="img" aria-label={`Mapa: ${[...counts].slice(0, 5).map(([c, n]) => `${place(c)} ${n}`).join(", ") || "sin datos"}`}>
      {w && Object.entries(w.WORLD).map(([c, d]) => { const n = counts.get(c) ?? 0, real = !c.startsWith("_"); return <path key={c} d={d} className={picked === c ? "on" : ""} strokeWidth={(0.6 * zoom) / small} {...(n ? { style: { fill: flat(hue(c)) } } : {})} {...(real ? { onPointerMove: point(c), onClick: () => onPick(c) } : {})} />; })}
      {w && [...counts].filter(([c, n]) => c && n).sort((x, y) => y[1] - x[1]).slice(0, 25).map(([c, n]) => ({ c, n, at: w.CENTERS[c] ?? w.DOTS[c] })).filter((x) => x.at).sort((x, y) => x.at![1] - y.at![1]).map(({ c, n, at }) => <g key={c} className="pin" transform={`translate(${at![0]} ${at![1]}) scale(${0.8 * (small > 1 ? 1.35 : 1) * Math.max(0.2, zoom / small)})`} onPointerMove={point(c)} onClick={() => onPick(c)}>{live && <circle r="13" className="ring" style={{ fill: flat(hue(c)) }} />}<Pin hue={hue(c)} n={n > 999 ? `${(n / 1000).toFixed(n > 9999 ? 0 : 1).replace(".", ",")}k` : String(n)} /></g>)}
    </svg>
    {tip && <div className="su-tip" style={{ left: tip.x, top: tip.y }}><b>{place(tip.c)}</b>{num(counts.get(tip.c) ?? 0)} {noun}</div>}
    {lost > 0 && <p className="su-fine">{num(lost)} sin país identificado</p>}
  </div>;
}
