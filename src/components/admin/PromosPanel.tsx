import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Gift, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { PRICING_KEY, usePricingAdmin } from "@/components/admin/PricingPanel";
import { DEFAULT_PRICING, planById } from "@/lib/billing";
import { PROMO_PLANS, PROMO_STATUS, promoBenefit, promoError, promoMax, type Promo } from "@/lib/promos";
import { addDays, dayLabel } from "@/lib/service";
import { siteQuery } from "@/lib/site-context";
import { serviceAdmin } from "@/lib/site.functions";
import { promosAdmin } from "@/lib/superadmin.functions";
import { uid } from "@/lib/uid";

const KINDS = [["month", "Meses gratis"], ["day", "Días gratis"], ["percent", "Descuento %"]] as const;
const kindOf = (p: Promo) => (p.kind === "percent" ? "percent" : p.unit);

/** SuperAdmin: promotions on the monthly fee. Saved apart from the prices, so restoring the factory prices keeps them. */
export function PromosPanel() {
  const pricing = usePricingAdmin().data?.pricing ?? DEFAULT_PRICING;
  const qc = useQueryClient();
  const call = useServerFn(promosAdmin);
  const q = useQuery({ queryKey: ["promos-admin"], queryFn: () => call({ data: { action: "get" } }) });
  const [edit, setEdit] = useState<Promo | null>(null);
  const [drop, setDrop] = useState<Promo | null>(null);
  const run = useMutation({
    mutationFn: (v: { data: { action: "save"; promo: Promo } | { action: "remove"; id: string }; ok: string }) => call({ data: v.data }),
    onSuccess: (r, v) => {
      qc.setQueryData(["promos-admin"], r);
      for (const key of [PRICING_KEY, ["billing"], ["service-admin"]]) void qc.invalidateQueries({ queryKey: key });
      setEdit(null); toast.success(v.ok);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  // Applying uses the same action as Plan y sitio → Gestionar; the server works out the dates and rejects a second use.
  const service = useServerFn(serviceAdmin);
  const sv = useQuery({ queryKey: ["service-admin"], queryFn: () => service({ data: { action: "get" } }) });
  const [token, setToken] = useState(uid);
  const [ask, setAsk] = useState<{ id: string; name: string; from: string; to: string } | null>(null);
  const apply = useMutation({
    mutationFn: (v: { id: string; to: string }) => service({ data: { action: "promo", id: v.id, to: v.to, token } }),
    onSuccess: (r) => {
      qc.setQueryData(["service-admin"], r);
      for (const key of [siteQuery.queryKey, ["billing"], ["menu-rows"], ["promos-admin"]]) void qc.invalidateQueries({ queryKey: key });
      setToken(uid()); toast.success("Promoción aplicada");
    },
    onError: (e) => { toast.error(e instanceof Error ? e.message : "No se pudo aplicar"); void sv.refetch(); void q.refetch(); },
  });
  const closed = sv.data?.service.state === "closed";
  const offer = (id: string) => (closed ? undefined : sv.data?.free.find((f) => f.id === id));
  const d = q.data, busy = run.isPending || apply.isPending;
  const planNames = (p: Promo) => p.plans.map((id) => planById(id, pricing).name).join(" y ");
  const set = (patch: Partial<Promo>) => setEdit((x) => (x ? { ...x, ...patch } : x));
  const plain = (p: Promo): Promo => ({ id: p.id, name: p.name, kind: p.kind, unit: p.unit, amount: p.amount, plans: p.plans, from: p.from, to: p.to, on: p.on, visible: p.visible });
  const error = edit ? promoError(edit) : "";
  const blank = (): Promo => ({ id: "", name: "", kind: "free", unit: "month", amount: 1, plans: ["pro", "multi"], from: d?.day ?? "", to: d ? addDays(d.day, 30) : "", on: true, visible: true });

  const form = edit && (
    <form className="grid gap-3 rounded-xl border p-3" onSubmit={(e) => { e.preventDefault(); if (!error) run.mutate({ data: { action: "save", promo: edit }, ok: "Promoción guardada" }); }}>
      <b>{edit.id ? "Editar promoción" : "Nueva promoción"}</b>
      <label className="sa-field"><span>Nombre (lo ve el cliente)</span><input className="adm-field" maxLength={60} placeholder="Primer mes gratis" value={edit.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <div><p className="sa-label">Beneficio</p>
        <div className="sa-seg">{KINDS.map(([k, label]) => <button key={k} type="button" className={kindOf(edit) === k ? "on" : ""} aria-pressed={kindOf(edit) === k}
          onClick={() => set(k === "percent" ? { kind: "percent", amount: 20 } : { kind: "free", unit: k, amount: k === "day" ? 15 : 1 })}>{label}</button>)}</div>
      </div>
      <div className="sa-grid">
        <label className="sa-field"><span>{edit.kind === "percent" ? "Porcentaje" : edit.unit === "day" ? "Días" : "Meses"}</span><input className="adm-field" type="number" inputMode="numeric" min={1} max={promoMax(edit)} value={edit.amount || ""} onChange={(e) => set({ amount: Math.floor(Number(e.target.value)) || 0 })} /></label>
        <label className="sa-field"><span>Vigente desde</span><input className="adm-field" type="date" value={edit.from} onChange={(e) => set({ from: e.target.value })} /></label>
        <label className="sa-field"><span>Vigente hasta (incluido)</span><input className="adm-field" type="date" value={edit.to} onChange={(e) => set({ to: e.target.value })} /></label>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm"><span className="font-semibold">Planes:</span>
        {PROMO_PLANS.map((id) => { const pl = planById(id, pricing); if (!pl.monthly && !edit.plans.includes(id)) return null;
          return <label key={id} className="flex items-center gap-2"><input type="checkbox" checked={edit.plans.includes(id)} onChange={(e) => set({ plans: PROMO_PLANS.filter((x) => (x === id ? e.target.checked : edit.plans.includes(x))) })} /> {pl.name}</label>; })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={edit.on} onChange={(e) => set({ on: e.target.checked })} /> Encendida</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={edit.visible} onChange={(e) => set({ visible: e.target.checked })} /> Mostrar al cliente en Suscripción</label>
      </div>
      <p className="text-xs text-muted-foreground">{edit.kind === "percent"
        ? `Vale para un solo pago de mensualidad. No se suma al descuento por 6 o 12 meses: se aplica el mayor.${edit.visible ? " El cliente también lo recibe al pagar desde Pagos." : " Oculta, solo la puedes usar tú al registrar el pago en Gestionar."}`
        : "Cubre la mensualidad con sus módulos, no el pago anual. No corre sola: la aplicas con el botón «Aplicar»."}</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2"><button className="btn-fire sm" disabled={busy || !!error}>{busy ? "Guardando…" : "Guardar promoción"}</button><button type="button" className="btn-ghost sm" disabled={busy} onClick={() => setEdit(null)}>Cancelar</button></div>
    </form>
  );

  return (
    <article className="sa-card">
      <h3><Gift size={19} /> Promociones</h3>
      <p>Días o meses gratis, o un descuento en la mensualidad. Cada promoción se usa una sola vez y no afecta el pago anual.</p>
      {!d ? <p className={q.isError ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{q.isError ? "No se pudieron leer las promociones." : "Cargando…"}</p> : <>
        {!d.promos.length && !edit && <p className="text-sm text-muted-foreground">Aún no hay promociones.</p>}
        {d.promos.map((p) => edit?.id === p.id ? <div key={p.id}>{form}</div> : (
          <div key={p.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3">
            <div className="min-w-0 flex-1 basis-56 text-sm [overflow-wrap:anywhere]">
              <b className="text-base">{p.name}</b> <span className={`sv-badge ${p.status === "live" ? "active" : p.status === "soon" ? "trial" : ""}`}>{PROMO_STATUS[p.status]}</span>
              <p>{promoBenefit(p)} · {planNames(p)}</p>
              <p className="text-muted-foreground">Del {dayLabel(p.from)} al {dayLabel(p.to)} · {p.visible ? "La ve el cliente" : "Oculta para el cliente"}</p>
              {p.kind === "free" && p.status === "live" && sv.data && !sv.isFetching && !offer(p.id) && <p className="text-muted-foreground">{closed ? "No se puede aplicar: el sitio está eliminado." : `No se puede aplicar: no incluye el plan actual (${sv.data.label}).`}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {(() => { const f = p.status === "live" ? offer(p.id) : undefined;
                return f && <button type="button" className="btn-fire sm" disabled={busy || sv.isFetching} aria-label={`Aplicar ${p.name}`} onClick={() => setAsk({ id: f.id, name: f.name, from: f.from, to: f.to })}><Gift size={15} /> Aplicar</button>; })()}
              <button type="button" className="btn-ghost sm" disabled={busy} onClick={() => run.mutate({ data: { action: "save", promo: { ...plain(p), on: !p.on } }, ok: p.on ? "Promoción apagada" : "Promoción encendida" })}>{p.on ? "Apagar" : "Encender"}</button>
              <button type="button" className="btn-ghost sm" disabled={busy} aria-label={`Editar ${p.name}`} onClick={() => setEdit(plain(p))}><Pencil size={15} /> Editar</button>
              <button type="button" className="btn-ghost sm" disabled={busy} aria-label={`Borrar ${p.name}`} onClick={() => setDrop(p)}><Trash2 size={15} /></button>
            </div>
          </div>
        ))}
        {edit && !edit.id ? form : !edit && <div><button type="button" className="btn-fire sm" onClick={() => setEdit(blank())}><Plus size={16} /> Nueva promoción</button></div>}
      </>}
      <ConfirmDialog open={!!ask} title={`¿Aplicar «${ask?.name ?? ""}»?`} confirmLabel="Aplicar"
        text={ask ? `Cubre del ${dayLabel(ask.from)} al ${dayLabel(ask.to)}. La desactivación pasa al ${dayLabel(ask.to)}, el servicio queda Activo y en Pagos se registra un movimiento de $0. Solo se puede usar una vez.${sv.data && d && ask.from > d.day ? ` Hoy la desactivación está en el ${dayLabel(sv.data.sub.paid_until)}: si esa fecha no es correcta, cámbiala antes en Plan y sitio → Gestionar.` : ""}` : ""}
        onCancel={() => setAsk(null)} onConfirm={() => { if (ask) apply.mutate(ask); setAsk(null); }} />
      <ConfirmDialog open={!!drop} title="¿Borrar la promoción?" text={`«${drop?.name ?? ""}» deja de estar disponible. Los pagos y días gratis ya registrados no cambian.`} confirmLabel="Borrar"
        onCancel={() => setDrop(null)} onConfirm={() => { if (drop) run.mutate({ data: { action: "remove", id: drop.id }, ok: "Promoción borrada" }); setDrop(null); }} />
    </article>
  );
}
