import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BadgeDollarSign, History, RotateCcw } from "lucide-react";
import { cop as fmt } from "@/lib/money";
import { DEFAULT_PRICING, MODULE_KEYS, modulesMonthly, monthlyAmount, pricingDiff, pricingWarnings, type ModuleKey, type PlanId, type Pricing } from "@/lib/billing";
import { MODULE_INFO } from "@/lib/pos";
import { pricingAdmin } from "@/lib/superadmin.functions";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";

export const PRICING_KEY = ["pricing-admin"] as const;
/** SuperAdmin: prices in force plus the restaurant's current plan. */
export function usePricingAdmin() {
  const call = useServerFn(pricingAdmin);
  return useQuery({ queryKey: PRICING_KEY, queryFn: () => call({ data: { action: "get" } }) });
}

const field = "adm-field";
const moduleName = (k: ModuleKey) => MODULE_INFO.find((m) => m.key === k)?.name ?? k;
const toInt = (v: string) => Math.max(0, Math.min(100_000_000, Math.floor(Number(v.replace(/\D/g, "")) || 0)));

function Money({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">{label}</span>
      <input className={field} inputMode="numeric" value={value ? value.toLocaleString("es-CO") : "0"} onChange={(e) => onChange(toInt(e.target.value))} />
    </label>
  );
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}</label>;
}

/** SuperAdmin: «Planes y precios». What is saved here is what Suscripción shows and what Pagos charges. */
export function PricingPanel() {
  const qc = useQueryClient();
  const call = useServerFn(pricingAdmin);
  const q = usePricingAdmin();
  const [p, setP] = useState<Pricing>(DEFAULT_PRICING);
  const [features, setFeatures] = useState<Record<string, string>>({});
  const [ask, setAsk] = useState<"save" | "reset" | null>(null);
  const load = (pr: Pricing) => { setP(pr); setFeatures(Object.fromEntries(pr.plans.map((x) => [x.id, x.features.join("\n")]))); };
  // Only when the prices change: saving a promotion refreshes the log and must not drop unsaved prices.
  const saved = q.data?.pricing;
  useEffect(() => { if (saved) load(saved); }, [saved]);
  const done = (r: Awaited<ReturnType<typeof call>>, msg: string) => {
    qc.setQueryData(PRICING_KEY, r); load(r.pricing);
    qc.invalidateQueries({ queryKey: ["billing"] }); qc.invalidateQueries({ queryKey: ["plan-admin"] });
    toast.success(msg);
  };
  const save = useMutation({
    mutationFn: (pr: Pricing) => call({ data: { action: "save", pricing: pr } }),
    onSuccess: (r) => done(r, "Precios guardados"),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const reset = useMutation({
    mutationFn: () => call({ data: { action: "reset" } }),
    onSuccess: (r) => done(r, "Se restauraron los valores de fábrica"),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo restaurar"),
  });
  if (!q.data) return <article className="sa-card"><h3><BadgeDollarSign size={19} /> Planes y precios</h3><p>{q.error ? (q.error as Error).message : "Cargando…"}</p></article>;

  // Features are edited as text (one per line) and folded in on save.
  const draft: Pricing = { ...p, plans: p.plans.map((x) => ({ ...x, features: (features[x.id] ?? "").split("\n").map((f) => f.trim()).filter(Boolean) })) };
  const changes = pricingDiff(q.data.pricing, draft);
  const warn = pricingWarnings(draft);
  const setPlan = (id: PlanId, patch: Partial<Pricing["plans"][number]>) => setP((x) => ({ ...x, plans: x.plans.map((pl) => (pl.id === id ? { ...pl, ...patch } : pl)) }));
  const setMod = (k: ModuleKey, patch: Partial<Pricing["modules"][ModuleKey]>) => setP((x) => ({ ...x, modules: { ...x.modules, [k]: { ...x.modules[k], ...patch } } }));
  const toggle = <T,>(list: T[], v: T, on: boolean) => (on ? [...list, v] : list.filter((i) => i !== v));
  const all = Object.fromEntries(MODULE_KEYS.map((k) => [k, true])) as Record<ModuleKey, boolean>;
  const sellable = draft.plans.filter((x) => !x.soon && x.monthly > 0);
  const busy = save.isPending || reset.isPending;

  return (
    <article className="sa-card">
      <h3><BadgeDollarSign size={19} /> Planes y precios</h3>
      <p>Lo que guardes aquí es lo que ve el cliente en Suscripción y lo que se cobra en Pagos (también con Wompi). Aplica a los pagos siguientes; los ya registrados no cambian. {q.data.custom ? "Hay precios personalizados." : "Se usan los valores de fábrica."}</p>

      <fieldset className="grid gap-3 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Planes</legend>
        {draft.plans.map((pl) => (
          <details key={pl.id} className="rounded-lg border p-3">
            <summary className="cursor-pointer font-semibold">{pl.name} {pl.soon ? <small className="font-normal text-muted-foreground">· Próximamente</small> : <small className="font-normal text-muted-foreground">· {fmt(pl.setup + pl.landingAddon)} / año{pl.monthly ? ` + ${fmt(pl.monthly)} / mes` : ""}</small>}</summary>
            <div className="mt-3 grid gap-2">
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Nombre</span><input className={field} maxLength={60} value={pl.name} onChange={(e) => setPlan(pl.id, { name: e.target.value })} /></label>
                <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Nombre con landing («Full»)</span><input className={field} maxLength={60} value={pl.fullName ?? ""} onChange={(e) => setPlan(pl.id, { fullName: e.target.value })} /></label>
              </div>
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
                <Money label="Anual sin landing" value={pl.setup} onChange={(n) => setPlan(pl.id, { setup: n })} />
                <Money label="Valor de la landing" value={pl.landingAddon} onChange={(n) => setPlan(pl.id, { landingAddon: n })} />
                <Money label="Mensualidad" value={pl.monthly} onChange={(n) => setPlan(pl.id, { monthly: n })} />
              </div>
              <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Frase corta (bajo el nombre del plan, en Suscripción)</span><input className={field} maxLength={160} value={pl.desc} onChange={(e) => setPlan(pl.id, { desc: e.target.value })} /></label>
              <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Nota bajo el precio</span><input className={field} maxLength={160} value={pl.note} onChange={(e) => setPlan(pl.id, { note: e.target.value })} /></label>
              <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Características (una por línea, en el orden en que se muestran)</span>
                <textarea className={`${field} min-h-36`} value={features[pl.id] ?? ""} onChange={(e) => setFeatures((f) => ({ ...f, [pl.id]: e.target.value }))} />
              </label>
              <Check label="Próximamente (se muestra pero no se puede elegir)" checked={!!pl.soon} onChange={(v) => setPlan(pl.id, { soon: v })} />
            </div>
          </details>
        ))}
      </fieldset>

      <fieldset className="grid gap-3 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Módulos (mensualidad)</legend>
        {MODULE_KEYS.map((k) => {
          const m = draft.modules[k];
          return (
            <div key={k} className="grid gap-2 rounded-lg border p-3">
              <b className="text-sm">{moduleName(k)}</b>
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
                <Money label={k === "facturacion" ? "Gestión / mes" : "Precio / mes"} value={m.price} onChange={(n) => setMod(k, { price: n })} />
                <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Descripción (vacía = la de siempre)</span><input className={field} maxLength={200} value={m.desc} onChange={(e) => setMod(k, { desc: e.target.value })} /></label>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span className="text-xs font-semibold">Se ofrece en:</span>
                {draft.plans.map((pl) => <Check key={pl.id} label={pl.name} checked={m.plans.includes(pl.id)} onChange={(v) => setMod(k, { plans: toggle(m.plans, pl.id, v) })} />)}
                <Check label="Próximamente" checked={m.soon} onChange={(v) => setMod(k, { soon: v })} />
              </div>
            </div>
          );
        })}
      </fieldset>

      <fieldset className="grid gap-2 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Paquete</legend>
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Nombre</span><input className={field} maxLength={60} value={p.pack.name} onChange={(e) => setP((x) => ({ ...x, pack: { ...x.pack, name: e.target.value } }))} /></label>
          <Money label="Precio / mes" value={p.pack.price} onChange={(n) => setP((x) => ({ ...x, pack: { ...x.pack, price: n } }))} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="text-xs font-semibold">Incluye:</span>
          {MODULE_KEYS.map((k) => <Check key={k} label={moduleName(k)} checked={p.pack.modules.includes(k)} onChange={(v) => setP((x) => ({ ...x, pack: { ...x.pack, modules: MODULE_KEYS.filter((m) => (m === k ? v : x.pack.modules.includes(m))) } }))} />)}
        </div>
        <p className="text-xs text-muted-foreground">Si el restaurante tiene activos todos los módulos del paquete, se cobra el precio del paquete en lugar de la suma.</p>
      </fieldset>

      <fieldset className="grid gap-2 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Descuentos, sedes y avisos</legend>
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-3">
          <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Descuento pagando 6 meses (%)</span><input className={field} type="number" inputMode="numeric" min={0} max={90} value={p.discounts.semester} onChange={(e) => setP((x) => ({ ...x, discounts: { ...x.discounts, semester: Math.min(90, toInt(e.target.value)) } }))} /></label>
          <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Descuento pagando 12 meses (%)</span><input className={field} type="number" inputMode="numeric" min={0} max={90} value={p.discounts.year} onChange={(e) => setP((x) => ({ ...x, discounts: { ...x.discounts, year: Math.min(90, toInt(e.target.value)) } }))} /></label>
          <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Días de aviso antes del vencimiento</span><input className={field} type="number" inputMode="numeric" min={0} max={60} value={p.reminderDays} onChange={(e) => setP((x) => ({ ...x, reminderDays: Math.min(60, toInt(e.target.value)) }))} /></label>
          <Money label="Sede adicional · anual" value={p.extraBranch.setup} onChange={(n) => setP((x) => ({ ...x, extraBranch: { ...x.extraBranch, setup: n } }))} />
          <Money label="Sede adicional · mensual" value={p.extraBranch.monthly} onChange={(n) => setP((x) => ({ ...x, extraBranch: { ...x.extraBranch, monthly: n } }))} />
          <Money label="3D y realidad aumentada · preparación inicial" value={p.arSetup} onChange={(n) => setP((x) => ({ ...x, arSetup: n }))} />
          <label className="grid min-w-0 gap-1 text-xs"><span className="font-semibold">Platos en 3D incluidos</span><input className={field} type="number" inputMode="numeric" min={1} max={1000} value={p.arDishes} onChange={(e) => setP((x) => ({ ...x, arDishes: Math.min(1000, toInt(e.target.value)) }))} /></label>
        </div>
      </fieldset>

      {sellable.length > 0 && (
        <div className="grid gap-1 rounded-xl border p-3 text-sm">
          <b>Vista previa · mensualidad con todos los módulos</b>
          {sellable.map((pl) => <span key={pl.id}>{pl.name}: {fmt(monthlyAmount(pl.id, 0, modulesMonthly(all, draft), draft))} / mes</span>)}
        </div>
      )}
      {warn.map((w) => <p key={w} className="text-sm text-destructive">{w}</p>)}
      {changes.length > 0 && <p className="text-sm text-muted-foreground">{changes.length} {changes.length === 1 ? "cambio sin guardar" : "cambios sin guardar"}.</p>}

      <div className="flex flex-wrap gap-2">
        <button className="btn-fire sm" disabled={!changes.length || busy} onClick={() => setAsk("save")}>{save.isPending ? "Guardando…" : "Guardar precios"}</button>
        {changes.length > 0 && <button className="btn-ghost sm" disabled={busy} onClick={() => load(q.data.pricing)}>Descartar cambios</button>}
        <button className="btn-ghost sm" disabled={!q.data.custom || busy} onClick={() => setAsk("reset")}><RotateCcw size={15} /> Restaurar valores de fábrica</button>
      </div>

      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer text-sm font-semibold"><History size={15} className="inline" /> Historial de cambios ({q.data.log.length})</summary>
        {q.data.log.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Aún no hay cambios.</p> : (
          <ul className="mt-2 grid gap-2">
            {q.data.log.map((l) => {
              const d = [...pricingDiff(l.before, l.after), ...l.notes];
              return (
                <li key={l.at} className="grid gap-0.5 border-b pb-2 text-sm last:border-0">
                  <b>{new Date(l.at).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })} · {l.who || "SuperAdmin"}</b>
                  {d.slice(0, 8).map((x) => <span key={x} className="break-words text-muted-foreground">{x}</span>)}
                  {d.length > 8 && <span className="text-muted-foreground">y {d.length - 8} más</span>}
                </li>
              );
            })}
          </ul>
        )}
      </details>

      <ConfirmDialog open={ask === "save"} title="¿Guardar los nuevos precios?" text={`Se aplicarán a los pagos siguientes. ${changes.slice(0, 6).join(" · ")}${changes.length > 6 ? ` · y ${changes.length - 6} más` : ""}`} confirmLabel="Guardar"
        onConfirm={() => { setAsk(null); save.mutate(draft); }} onCancel={() => setAsk(null)} />
      <ConfirmDialog open={ask === "reset"} title="¿Restaurar los valores de fábrica?" text="Se borran los precios personalizados y vuelven los del sistema. Queda registrado en el historial." confirmLabel="Restaurar"
        onConfirm={() => { setAsk(null); reset.mutate(); }} onCancel={() => setAsk(null)} />
    </article>
  );
}
