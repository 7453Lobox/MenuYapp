import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Eye, Globe2, History, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { PasswordField } from "@/components/admin/PasswordField";
import { daysLeft } from "@/lib/billing";
import { COUNTRIES, country } from "@/lib/country";
import { platformAdmin, type RestaurantRow } from "@/lib/platform.functions";
import { STATE_LABEL } from "@/lib/service";
import { TEMPLATES } from "@/templates/registry";
import { date, fail, num, PLATFORM, Stats, useFilter } from "./shared";

const PLAN: Record<string, string> = { esencial: "Esencial", pro: "Pro", multi: "Multi-Sedes" };
const STATES = [["", "Todos"], ["trial", "En prueba"], ["active", "Activos"], ["vencen", "Vencen en 7 días"], ["suspended", "Suspendidos"], ["demo", "Demos"]] as const;
const left = (r: RestaurantRow) => daysLeft(r.state === "trial" ? r.trialEnds : r.paidUntil), stopped = (r: RestaurantRow) => r.state === "suspended" || r.state === "closed";
export function Restaurants({ list }: { list: RestaurantRow[] }) {
  const { go } = useFilter(), [q, setQ] = useState(""), [state, setState] = useState<(typeof STATES)[number][0]>(""), [plan, setPlan] = useState(""), [land, setLand] = useState(""), [add, setAdd] = useState(false);
  const real = list.filter((r) => !r.demo), off = real.filter(stopped).length, used = q || state || plan || land;
  const shown = useMemo(() => { const n = q.trim().toLowerCase(); return list.filter((r) => (state === "demo" ? r.demo : !r.demo) && (!state || state === "demo" || (state === "vencen" ? !stopped(r) && left(r) <= 7 : state === "suspended" ? stopped(r) : r.state === state)) && (!plan || r.plan === plan) && (!land || r.country === land) && (!n || `${r.name} ${r.slug} ${r.owner} ${r.ownerName}`.toLowerCase().includes(n))); }, [list, q, state, plan, land]);
  return <>
    <Stats list={[{ n: num(real.length), label: "empresas" }, { n: num(real.length - off), label: "operando", note: `${real.filter((r) => r.state === "trial").length} en prueba` }, { n: num(off), label: "suspendidas", tone: off ? "bad" : undefined }]} />
    <div className="su-filters"><label className="su-f grow"><span>Buscar</span><input className="adm-field" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, dirección o correo del dueño" /></label>
      <label className="su-f"><span>Estado</span><select className="adm-field" value={state} onChange={(e) => setState(e.target.value as typeof state)}>{STATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="su-f"><span>Plan</span><select className="adm-field" value={plan} onChange={(e) => setPlan(e.target.value)}><option value="">Todos</option>{Object.entries(PLAN).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="su-f"><span>País</span><select className="adm-field" value={land} onChange={(e) => setLand(e.target.value)}><option value="">Todos</option>{[...new Set(list.map((r) => r.country))].map((c) => <option key={c} value={c}>{country(c).name}</option>)}</select></label>
      {used && <button type="button" className="btn-ghost sm" onClick={() => { setQ(""); setState(""); setPlan(""); setLand(""); }}><X size={15} /> Limpiar</button>}<button type="button" className="btn-fire sm" aria-expanded={add} onClick={() => setAdd(!add)}><Plus size={17} /> Nueva empresa</button></div>
    {add && <Create onDone={() => setAdd(false)} />}
    {!shown.length ? <div className="ed-empty"><b>No hay restaurantes aquí</b><p>Cambia el filtro o crea el primero.</p></div> : <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Empresa</th><th>País</th><th>Plan</th><th>Estado</th><th>Usuarios</th><th>Pedidos del mes</th><th>Alta</th><th><span className="sr-only">Acciones</span></th></tr></thead><tbody>{shown.map((r) => <tr key={r.slug}>
      <td data-l="Empresa"><b>{r.name}</b><small>{r.slug}</small><small>{r.owner || "sin dueño"}</small></td><td data-l="País">{country(r.country).name}</td><td data-l="Plan">{PLAN[r.plan] ?? r.plan}<small>{r.items} platos</small></td>
      <td data-l="Estado"><span className={`pf-state ${r.state}`}>{STATE_LABEL[r.state]}</span>{!r.demo && r.state !== "closed" && <small>{left(r) < 0 ? `venció hace ${-left(r)} días` : `quedan ${left(r)} días`}</small>}</td>
      <td data-l="Usuarios">{r.users} / {r.usersMax}</td><td data-l="Pedidos del mes">{num(r.ordersMonth)}</td><td data-l="Alta">{date(r.createdAt)}</td>
      <td className="su-acts"><a className="icon-btn" href={`/r/${r.slug}`} target="_blank" rel="noopener noreferrer" title="Ver su página" aria-label={`Ver la página de ${r.name}`}><ExternalLink size={16} /></a><button type="button" className="icon-btn" title="Su bitácora" aria-label={`Bitácora de ${r.name}`} onClick={() => go({ tab: "bitacora", src: "cambios", slug: r.slug, days: 30 })}><History size={16} /></button><button type="button" className="icon-btn" title="Sus visitas en el mapa" aria-label={`Visitas de ${r.name} en el mapa`} onClick={() => go({ tab: "mapa", ver: "visitas", slug: r.slug, days: 30 })}><Globe2 size={16} /></button><a className="btn-fire sm" href={`/superadmin/${r.slug}`}><Eye size={15} /> Gestionar</a></td></tr>)}</tbody></table></div>}
  </>;
}
function Create({ onDone }: { onDone: () => void }) {
  const call = useServerFn(platformAdmin), qc = useQueryClient();
  const [d, setD] = useState({ name: "", country: "CO", template: "brasa", whatsapp: "", city: "", sample: true, owner: "", email: "", password: "" });
  const m = useMutation({ mutationFn: () => call({ data: { action: "create", restaurant: { name: d.name, country: d.country, lang: "es", template: d.template, whatsapp: d.whatsapp, city: d.city, sample: d.sample }, owner: { name: d.owner, email: d.email, password: d.password } } }), onSuccess: (r) => { qc.setQueryData(PLATFORM, r); if (r.waiting) toast.info(`Restaurante creado. ${d.email} ya tenía una cuenta: entra con su contraseña de siempre en /panel/${r.created} y, solo la primera vez, escribe como clave la que pusiste aquí. Tiene 7 días.`, { duration: 20000 }); else toast.success("Restaurante creado, con 14 días de prueba"); onDone(); if (r.created) window.open(`/superadmin/${r.created}`, "_blank"); }, onError: fail });
  const field = (k: "name" | "whatsapp" | "city" | "owner" | "email", label: string, type = "text") => <label className="sa-field"><span>{label}</span><input className="adm-field" type={type} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>;
  return <form className="sa-card" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><h3>Nuevo restaurante (Llave en Mano)</h3><p>Queda listo con su plantilla. Después abres su ficha para poner la marca y entras a su panel a montar la carta.</p>
    <div className="sa-grid">{field("name", "Restaurante")}{field("whatsapp", "WhatsApp")}{field("city", "Ciudad")}
      <label className="sa-field"><span>País</span><select className="adm-field" value={d.country} onChange={(e) => setD({ ...d, country: e.target.value })}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
      <label className="sa-field"><span>Plantilla</span><select className="adm-field" value={d.template} onChange={(e) => setD({ ...d, template: e.target.value })}>{TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.niches[0]}</option>)}</select></label>
      {field("owner", "Nombre del dueño")}{field("email", "Correo del dueño", "email")}<label className="sa-field"><span>Contraseña inicial</span><PasswordField value={d.password} onChange={(v) => setD({ ...d, password: v })} placeholder="El dueño la cambia al entrar" /></label></div>
    <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={d.sample} onChange={(e) => setD({ ...d, sample: e.target.checked })} /> Cargar la carta de ejemplo de la plantilla</label>
    <div className="flex gap-2"><button className="btn-fire" disabled={m.isPending}>{m.isPending ? "Creando…" : "Crear"}</button><button type="button" className="btn-ghost" onClick={onDone}>Cancelar</button></div></form>;
}
