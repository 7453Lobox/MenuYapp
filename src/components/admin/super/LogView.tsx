import { Fragment, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, BadgePlus, Ban, Globe2, Info, Layers, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { ACTIONS, actionInfo, actionsOf, MODULES, type Tone } from "@/lib/audit";
import type { LogRow } from "@/lib/control";
import { ROLE_LABEL } from "@/lib/team-rules";
import { KIND_NAME, type VisitKind } from "@/lib/visits";
import { Chips, Export, fail, Find, Loading, num, Pager, Period, place, PlaceFilters, Stats, useAsk, useControl, useFilter, when } from "./shared";

const ICON: Record<Tone, typeof Info> = { add: BadgePlus, edit: Pencil, del: Trash2, alert: AlertTriangle, info: Info };
const role = (r: string) => (r === "superadmin" ? "Super Admin" : (ROLE_LABEL as Record<string, string>)[r] ?? r);
/** Who changed what, when and from where; and the visits, one by one. Same filters as the map. */
export function LogView() {
  const { f, s, set, go } = useFilter(), src = s.src ?? "cambios", call = useControl(), [seal, setSeal] = useState<{ ok: boolean; total: number; broken: number | null } | null>(null);
  const log = useAsk("log", { action: "log", f }, { enabled: src === "cambios", refetchInterval: f.page ? false : 10_000 }), visits = useAsk("visits", { action: "visits", f }, { enabled: src === "visitas", refetchInterval: f.page ? false : 10_000 });
  const verify = useMutation({ mutationFn: () => call({ data: { action: "verify" } }), onSuccess: (r) => { if (r.kind === "verify") setSeal(r); }, onError: fail });
  const l = log.data, v = visits.data, today = { days: 1 as const };
  return <>
    <p className="su-lead">Quién cambió qué, cuándo y desde dónde. Nadie puede editar ni borrar estos registros desde la aplicación.</p>
    <div className="su-bar"><div className="su-seg" role="group" aria-label="Qué ver">{([["cambios", "Cambios del equipo"], ["visitas", "Visitas"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={src === k} className={src === k ? "on" : ""} onClick={() => set({ src: k })}>{t}</button>)}</div>
      <div className="su-end"><button type="button" className="btn-ghost sm" onClick={() => go({ tab: "mapa", ver: src === "visitas" ? "visitas" : "equipo" })}><Globe2 size={16} /> Ver en el mapa</button><Export what={src === "visitas" ? "visits" : "log"} />{src === "cambios" && <button type="button" className="btn-ghost sm" disabled={verify.isPending} onClick={() => verify.mutate()}><ShieldCheck size={16} /> {verify.isPending ? "Revisando…" : "Verificar integridad"}</button>}</div></div>
    {seal && <p className={`su-seal ${seal.ok ? "" : "bad"}`} role="status">{seal.ok ? <ShieldCheck size={19} /> : <AlertTriangle size={19} />}{seal.ok ? `Bitácora íntegra: se revisaron ${num(seal.total)} registros y ninguno fue alterado.` : `Alguien modificó la base de datos por fuera: la cadena se rompe en el registro ${seal.broken ? `#${seal.broken}` : "final"}. Escríbenos antes de borrar nada.`}<button type="button" className="su-link" onClick={() => setSeal(null)}>Cerrar</button></p>}
    {src === "cambios" && l && <Stats list={[
      { n: num(l.cards.edits), label: "cambios hoy" }, { n: num(l.cards.users), label: "usuarios activos hoy" },
      { n: num(l.cards.fails), label: "ingresos fallidos hoy", tone: l.cards.fails ? "bad" : undefined, onClick: () => set({ ...today, module: "Seguridad", event: "login.fail" }) }, { n: num(l.cards.blocks), label: "bloqueos hoy", tone: l.cards.blocks ? "bad" : undefined, onClick: () => set({ ...today, module: "Seguridad", event: "login.block" }) },
      { n: num(l.cards.alerts), label: "alertas en 7 días", tone: l.cards.alerts ? "bad" : undefined, onClick: () => set({ days: 7, alerts: true, event: "", module: "" }) }]} />}
    <div className="su-filters">{src === "cambios" ? <>
      <label className="su-f"><span>Usuario</span><select className="adm-field" value={f.user} onChange={(e) => set({ user: e.target.value })}><option value="">Todos</option>{l?.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="su-f"><span>Módulo</span><select className="adm-field" value={f.module} onChange={(e) => set({ module: e.target.value, event: "" })}><option value="">Todos</option>{MODULES.map((m) => <option key={m}>{m}</option>)}</select></label>
      <label className="su-f"><span>Evento</span><select className="adm-field" value={f.event} onChange={(e) => set({ event: e.target.value })}><option value="">Todos</option>{(f.module ? actionsOf(f.module) : Object.keys(ACTIONS)).map((k) => <option key={k} value={k}>{actionInfo(k).text}</option>)}</select></label></>
      : <label className="su-f"><span>Página</span><select className="adm-field" value={f.kind} onChange={(e) => set({ kind: e.target.value as VisitKind })}><option value="">Todas</option>{(["web", "menu", "demo", "panel"] as const).map((k) => <option key={k} value={k}>{KIND_NAME[k]}</option>)}</select></label>}
      <PlaceFilters /><Period /><Find value={f.text} onChange={(text) => set({ text })} hint={src === "cambios" ? "Texto, valor o dirección IP" : "Ciudad, equipo, IP o sitio de origen"} /></div>
    <Chips />
    {src === "cambios" ? !l ? <Loading error={log.isError} /> : <><p className="su-count">{num(l.total)} registros</p><Changes list={l.list} /><Pager total={l.total} size={l.size} page={f.page} onPage={(page) => go({ page })} /></>
      : !v ? <Loading error={visits.isError} /> : <><p className="su-count">{num(v.total)} visitas</p>{!v.list.length ? <p className="su-none">No hay visitas con estos filtros.</p> : <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Fecha</th><th>Desde</th><th>IP</th><th>Qué vio</th><th>Equipo</th><th>Pantalla</th><th>Llegó desde</th><th>Tiempo</th></tr></thead><tbody>{v.list.map((x) => <tr key={x.id}>
        <td data-l="Fecha">{when(x.at)}</td><td data-l="Desde"><button type="button" className="su-link" onClick={() => set({ country: x.country || "--" })}>{place(x.country)}</button><small>{x.city}</small></td><td data-l="IP"><code>{x.ip || "—"}</code></td><td data-l="Qué vio">{x.restaurant || KIND_NAME[x.kind]}<small>{x.path} · {x.pages} {x.pages === 1 ? "página" : "páginas"}</small></td><td data-l="Equipo">{x.device || x.form}<small>{[x.os, x.browser].filter(Boolean).join(" · ")}</small></td><td data-l="Pantalla">{x.screen || "—"}<small>{x.lang.toUpperCase()}</small></td><td data-l="Llegó desde">{x.source}</td><td data-l="Tiempo">{x.minutes < 1 ? "menos de 1 min" : `${Math.round(x.minutes)} min`}</td></tr>)}</tbody></table></div>}<Pager total={v.total} size={v.size} page={f.page} onPage={(page) => go({ page })} /></>}
  </>;
}
/** A photo or a colour is shown as it looks; the rest, as text. */
const Seen = ({ v }: { v: string }) => { const [gone, setGone] = useState(false); return /^(\/api\/media\/|\/(t|s)\/)\S+$/.test(v) && !gone ? <a href={v} target="_blank" rel="noopener noreferrer"><img className="su-shot" src={v} alt="Foto" loading="lazy" onError={() => setGone(true)} /></a> : gone ? <>Foto que ya no está guardada</> : /^#[0-9a-f]{6}$/i.test(v) ? <span className="su-color"><i style={{ background: v }} />{v}</span> : <>{v}</>; };
function Changes({ list }: { list: LogRow[] }) {
  const { set } = useFilter(), [open, setOpen] = useState<number | null>(null);
  if (!list.length) return <p className="su-none">No hay registros con estos filtros.</p>;
  return <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Fecha</th><th>Usuario</th><th>Módulo</th><th>Evento</th><th>Registro</th><th>Qué pasó</th><th>Origen</th></tr></thead><tbody>{list.map((x) => {
    const i = actionInfo(x.action), I = x.action === "login.block" || x.action === "account.block" ? Ban : ICON[i.tone], on = open === x.id;
    return <Fragment key={x.id}><tr className={on ? "on" : ""}>
      <td data-l="Fecha">{when(x.at, true)}</td><td data-l="Usuario">{x.userId ? <button type="button" className="su-link" onClick={() => set({ user: x.userId! })}>{x.who || "Cuenta"}</button> : x.who || "Sin sesión"}<small>{role(x.role)}</small></td><td data-l="Módulo">{i.module}</td>
      <td data-l="Evento"><span className={`su-tag ${i.tone}`}><I size={13} aria-hidden /> {i.label}</span></td>
      <td data-l="Registro">{x.ref || "—"}{x.restaurant && x.restaurant !== x.ref && <small><button type="button" className="su-link" onClick={() => set({ slug: x.slug })}>{x.restaurant}</button></small>}</td>
      <td data-l="Qué pasó">{i.text}{x.detail && <small>{x.detail}</small>}<button type="button" className="su-link" aria-expanded={on} onClick={() => setOpen(on ? null : x.id)}>{on ? "Ocultar" : x.changes.length ? `Ver detalle (${x.changes.length})` : "Ver detalle"}</button></td>
      <td data-l="Origen"><code>{x.ip || "—"}</code><small>{[x.device, x.os, x.browser].filter(Boolean).join(" · ") || "Sin dato"}</small><small>{x.country ? place(x.country) : ""}</small></td></tr>
      {on && <tr className="detail"><td colSpan={7}>{x.changes.length > 0 && <table className="su-table small diff"><thead><tr><th>Campo</th><th>Antes</th><th>Después</th></tr></thead><tbody>{x.changes.map((c, n) => <tr key={n}><td><b>{c.field}</b></td><td><Seen v={c.from} /></td><td><Seen v={c.to} /></td></tr>)}</tbody></table>}
        <p>{x.seal ? <>Registro #{x.seal} · huella <code>{x.hash}</code></> : "Se está sellando…"}{x.together > 1 && <button type="button" className="su-link" onClick={() => set({ op: x.op, event: "", module: "", user: "" })}><Layers size={14} /> Ver los {x.together} registros de esta misma operación</button>}</p></td></tr>}</Fragment>;
  })}</tbody></table></div>;
}
