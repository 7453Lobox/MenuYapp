import { useEffect, useState } from "react";
import { CalendarClock, Paintbrush, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useTenant } from "@/lib/site-context";
import { uid } from "@/lib/uid";
import { newDesign, variant, type Design, type Plan } from "@/templates/design";
import { template } from "@/templates/registry";
import { LookPreview } from "./LookPreview";
import { useDesignBox, useDesignSave } from "./useDesign";

const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"], ORDER = [1, 2, 3, 4, 5, 6, 0];
const when = (v: string) => new Date(v).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** «Diseño»: what the customers see now, the saved designs, the schedule and the earlier versions. */
export function DesignHome() {
  const { slug, template: tpl } = useTenant(), q = useDesignBox(), m = useDesignSave(), b = q.data;
  const [ask, setAsk] = useState<{ title: string; text: string; ok: string; run: () => void } | null>(null);
  if (!b) return <p>{q.isError ? "No se pudo cargar el diseño. Revisa tu conexión." : "Cargando…"}</p>;
  const live = b.live ?? newDesign(template(tpl).id), v = variant(live.v)!, now = b.plans.find((p) => p.id === b.now), showing = now && b.saved.find((s) => s.id === now.saved);
  const publish = (d: Design, name: string) => setAsk({ title: `¿Publicar «${name}»?`, text: "Tus clientes lo verán de inmediato. El diseño actual queda guardado en las versiones anteriores.", ok: "Publicar", run: () => m.mutate({ action: "publish", design: d }, { onSuccess: () => toast.success("Diseño publicado") }) });
  return <div className="ds">
    <section className="ds-now"><LookPreview v={v} /><div><p>{showing ? `Ahora se muestra «${showing.name}», el diseño programado. El publicado es:` : "Así ven tu menú tus clientes"}</p><h2>{v.name}</h2><p>{v.tagline}. Categoría {template(v.tpl).name}.</p>{b.draft && <p className="ds-draft">Tienes cambios sin publicar.</p>}<a className="btn-fire" href={`/panel/${slug}/editor`}><Paintbrush size={18} /> {b.draft ? "Seguir editando" : "Abrir el editor"}</a></div></section>
    <section><h2>Mis diseños guardados</h2>{b.saved.length ? <ul className="ds-saved">{b.saved.map((s) => <li key={s.id}><LookPreview v={s.d.v} /><b>{s.name}</b><small>{variant(s.d.v)?.name}</small><div><a className="btn-ghost sm" href={`/panel/${slug}/editor?abrir=${s.id}`}>Editar</a><button type="button" className="btn-ghost sm" onClick={() => publish(s.d, s.name)}>Publicar</button><button type="button" className="icon-btn" aria-label={`Borrar ${s.name}`} onClick={() => setAsk({ title: `¿Borrar «${s.name}»?`, text: "También se quita de los horarios programados.", ok: "Borrar", run: () => m.mutate({ action: "remove", id: s.id }) })}><Trash2 size={16} /></button></div></li>)}</ul> : <p>Guarda en el editor los diseños que quieras tener listos: el de Navidad, el del almuerzo, el de la noche.</p>}</section>
    <Schedule key={JSON.stringify(b.plans)} plans={b.plans} saved={b.saved} now={b.now} busy={m.isPending} onSave={(plans) => m.mutate({ action: "plans", plans }, { onSuccess: () => toast.success("Horarios guardados") })} />
    <section><h2>Versiones anteriores</h2>{b.versions.length ? <ul className="ds-list">{b.versions.map((x) => <li key={x.id}><LookPreview v={x.d.v} /><span><b>{variant(x.d.v)?.name}</b><small>Estuvo publicada hasta el {when(x.at)}</small></span><button type="button" className="btn-ghost sm" onClick={() => publish(x.d, variant(x.d.v)?.name ?? "")}>Volver a esta</button></li>)}</ul> : <p>Cada vez que publiques, el diseño que tenías queda aquí para volver a él.</p>}</section>
    <ConfirmDialog open={!!ask} title={ask?.title ?? ""} text={ask?.text ?? ""} confirmLabel={ask?.ok ?? ""} onCancel={() => setAsk(null)} onConfirm={() => { ask?.run(); setAsk(null); }} />
  </div>;
}
function Schedule({ plans, saved, now, busy, onSave }: { plans: Plan[]; saved: { id: string; name: string }[]; now: string | null; busy: boolean; onSave: (p: Plan[]) => void }) {
  const [list, setList] = useState(plans), changed = JSON.stringify(list) !== JSON.stringify(plans);
  useEffect(() => { if (!changed) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", f); return () => removeEventListener("beforeunload", f); }, [changed]);
  const set = (id: string, p: Partial<Plan>) => setList((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  return <section><h2>Cambiar de diseño solo</h2><p>Programa un diseño guardado para unos días y horas, o entre dos fechas. Al terminar vuelve el publicado. Si dos coinciden, gana el primero de la lista.</p>
    {list.map((p) => <fieldset key={p.id} className="ds-plan"><legend className="sr-only">Horario programado</legend>
      <div className="ds-plan-top"><button type="button" role="switch" aria-checked={p.on} aria-label="Activo" onClick={() => set(p.id, { on: !p.on })}><span className={`adm-switch ${p.on ? "on" : ""}`} /></button><select className="adm-field" aria-label="Diseño" value={p.saved} onChange={(e) => set(p.id, { saved: e.target.value })}>{saved.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>{now === p.id && <small>Se muestra ahora</small>}<button type="button" className="icon-btn" aria-label="Quitar este horario" onClick={() => setList((l) => l.filter((x) => x.id !== p.id))}><Trash2 size={16} /></button></div>
      <div className="ds-days">{ORDER.map((d) => <button key={d} type="button" className={`qr-seg ${p.days.includes(d) ? "on" : ""}`} aria-pressed={p.days.includes(d)} onClick={() => set(p.id, { days: p.days.includes(d) ? p.days.filter((x) => x !== d) : [...p.days, d] })}>{DAYS[d]}</button>)}</div>
      <div className="ds-when"><label>De<input className="adm-field" type="time" required value={p.from} onChange={(e) => set(p.id, { from: e.target.value })} /></label><label>A<input className="adm-field" type="time" required value={p.to} onChange={(e) => set(p.id, { to: e.target.value })} /></label><label>Desde el día (opcional)<input className="adm-field" type="date" value={p.start} onChange={(e) => set(p.id, { start: e.target.value })} /></label><label>Hasta el día (opcional)<input className="adm-field" type="date" value={p.end} onChange={(e) => set(p.id, { end: e.target.value })} /></label></div></fieldset>)}
    <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost sm" disabled={!saved.length || list.length >= 10} onClick={() => setList((l) => [...l, { id: uid(), saved: saved[0]!.id, on: true, days: [0, 1, 2, 3, 4, 5, 6], from: "18:00", to: "23:00", start: "", end: "" }])}><CalendarClock size={16} /> Programar un diseño</button>{changed && <button type="button" className="btn-fire sm" disabled={busy || list.some((p) => !p.days.length || !p.from || !p.to)} onClick={() => onSave(list)}>Guardar horarios</button>}</div>{!saved.length && <p>Primero guarda un diseño desde el editor.</p>}</section>;
}
