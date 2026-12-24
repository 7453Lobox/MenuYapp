import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Gift, LayoutTemplate, Settings2 } from "lucide-react";
import { cop as fmt } from "@/lib/money";
import { allowedModes, annualPrice, monthlyAmount, normalizeMode, planById, planLabel, SITE_MODE_LABEL, type SiteMode } from "@/lib/billing";
import { planAdmin } from "@/lib/superadmin.functions";
import { usePricingAdmin } from "@/components/admin/PricingPanel";
import { DEFAULT_PRICING } from "@/lib/billing";
import { ServicePanel } from "@/components/admin/ServicePanel";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";

type PlanChoice = "esencial" | "pro" | "multi";
const MODE_HELP: Record<SiteMode, string> = {
  full: "Landing principal con animaciones y página de carta con pedidos.",
  menu: "Solo la carta con pedidos: el inicio del sitio abre directamente la carta.",
  landing: "Solo la landing: presenta el restaurante, sin carrito ni página de carta; los pedidos van por WhatsApp.",
};

/** SuperAdmin: plan, what the public site shows and the landing bonus. Changes apply at once. */
export function PlanModePanel() {
  const [managing, setManaging] = useState(false);
  const qc = useQueryClient();
  const call = useServerFn(planAdmin);
  const current = useQuery({ queryKey: ["plan-admin"], queryFn: () => call({ data: { action: "get" } }) });
  const pr = usePricingAdmin().data?.pricing ?? DEFAULT_PRICING;
  const [plan, setPlan] = useState<PlanChoice>("pro");
  const [mode, setMode] = useState<SiteMode>("full");
  const [bonus, setBonus] = useState(false);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    const c = current.data;
    if (c) { setPlan(c.plan as PlanChoice); setMode(c.mode); setBonus(c.bonus); }
  }, [current.data]);
  const save = useMutation({
    mutationFn: () => call({ data: { action: "set", plan, mode, bonus: bonus && mode === "full" && plan !== "esencial" } }),
    onSuccess: (r) => {
      qc.setQueryData(["plan-admin"], r);
      qc.invalidateQueries({ queryKey: ["billing"] });
      qc.invalidateQueries({ queryKey: ["pricing-admin"] });
      qc.invalidateQueries({ queryKey: ["menu-rows"] });
      toast.success("Plan y modalidad actualizados");
    },
    onError: (e: Error) => toast.error(e.message || "No se pudo guardar"),
  });
  const pickPlan = (p: PlanChoice) => { setPlan(p); setMode((m) => normalizeMode(p, m)); };
  const canBonus = plan !== "esencial" && mode === "full";
  const c = current.data;
  const changed = !!c && (c.plan !== plan || c.mode !== mode || c.bonus !== (canBonus && bonus));
  const yearly = annualPrice(plan, mode, canBonus && bonus, pr);
  const monthly = monthlyAmount(plan, 0, 0, pr);

  if (managing) return <ServicePanel onBack={() => setManaging(false)} />;
  return (
    <article className="sa-card">
      <div className="sv-top"><h3><LayoutTemplate size={19} /> Plan y modalidad del sitio</h3>
        <button type="button" className="btn-fire sm" onClick={() => setManaging(true)}><Settings2 size={16} /> Gestionar</button></div>
      <p>Define el plan contratado y qué muestra la web pública. El cambio se aplica de inmediato en el sitio y en la pestaña Suscripción.</p>
      {current.isLoading ? <p className="text-sm text-muted-foreground">Cargando…</p> : current.isError ? <p className="text-sm text-destructive">No se pudo leer la suscripción.</p> : (
        <>
          <div>
            <p className="sa-label">Plan</p>
            <div className="sa-seg">
              {(["esencial", "pro", "multi"] as const).map((p) => (
                <button key={p} type="button" className={plan === p ? "on" : ""} aria-pressed={plan === p} onClick={() => pickPlan(p)}>{planById(p, pr).name}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="sa-label">Modalidad</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {allowedModes(plan).map((m) => (
                <button key={m} type="button" className={`sa-option ${mode === m ? "on" : ""}`} aria-pressed={mode === m} onClick={() => setMode(m)}>
                  <b>{SITE_MODE_LABEL[m]}</b><span>{MODE_HELP[m]}</span>
                </button>
              ))}
            </div>
          </div>
          <label className={`sa-bonus ${canBonus ? "" : "off"}`}>
            <input type="checkbox" checked={canBonus && bonus} disabled={!canBonus} onChange={(e) => setBonus(e.target.checked)} />
            <Gift size={18} />
            <span><b>Landing de regalo (bono)</b><small>{canBonus ? `El cliente tiene Menú + Landing al precio sin landing: ahorra ${fmt(planById(plan, pr).landingAddon)} al año.` : "Disponible en Pro y Multi-Sedes con la modalidad Menú + Landing."}</small></span>
          </label>
          <div className="sa-summary">
            <div><small>Quedaría como</small><b>{planLabel(plan, mode, pr)}</b><span>{SITE_MODE_LABEL[mode]}{canBonus && bonus ? " · landing de regalo" : ""}</span></div>
            <div className="text-right"><b>{fmt(yearly)} / año</b>{monthly > 0 && <span>+ {fmt(monthly)} / mes servidor y mantenimiento</span>}</div>
          </div>
          <div><button className="btn-fire sm" disabled={!changed || save.isPending} onClick={() => setAsk(true)}>{save.isPending ? "Guardando…" : "Guardar cambios"}</button></div>
        </>
      )}
      <ConfirmDialog open={ask} title="¿Aplicar el cambio de plan?" text={`El sitio pasará a «${SITE_MODE_LABEL[mode]}» con el plan ${planLabel(plan, mode, pr)} (${fmt(yearly)} / año). El cambio se ve de inmediato en la web pública.`} confirmLabel="Aplicar"
        onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); save.mutate(); }} />
    </article>
  );
}
