import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Boxes } from "lucide-react";
import { DEFAULT_MODULES, MODULE_INFO, type Modules } from "@/lib/pos";
import { DEFAULT_PRICING, modulesMonthly, type PlanId } from "@/lib/billing";
import { usePricingAdmin } from "@/components/admin/PricingPanel";
import { cop as fmt } from "@/lib/money";
import { POS_SETTINGS_KEY, usePosCall, usePosSettings } from "./shared";

/** SuperAdmin: modules contracted by this restaurant. */
export function ModulesPanel() {
  const settings = usePosSettings();
  const call = usePosCall();
  const pricing = usePricingAdmin();
  const pr = pricing.data?.pricing ?? DEFAULT_PRICING, plan = (pricing.data?.plan ?? "pro") as PlanId;
  const qc = useQueryClient();
  const [m, setM] = useState<Modules>(DEFAULT_MODULES);
  useEffect(() => { if (settings.data) setM(settings.data.modules); }, [settings.data]);
  const save = useMutation({
    mutationFn: () => call({ action: "setModules", modules: m }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: POS_SETTINGS_KEY }); qc.invalidateQueries({ queryKey: ["menu-rows"] }); toast.success("Módulos actualizados"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const changed = !!settings.data && JSON.stringify(settings.data.modules) !== JSON.stringify(m);
  return (
    <article className="sa-card">
      <h3><Boxes size={19} /> Módulos contratados</h3>
      <p>Activa lo que este restaurante tiene contratado. Las pestañas y opciones aparecen solo para lo activo.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {MODULE_INFO.map((info) => {
          const on = m[info.key], mp = pr.modules[info.key];
          // «Planes y precios» decides if the module is offered in this plan. One that is not on sale yet can still be turned on here for a restaurant that is testing it.
          const off = !mp.plans.includes(plan), locked = off && !on;
          return (
            <button key={info.key} type="button" disabled={locked} className={`sa-option ${on ? "on" : ""} ${locked ? "opacity-60" : ""}`} aria-pressed={on}
              onClick={() => setM((x) => ({ ...x, [info.key]: !x[info.key], ...(info.key === "caja" && on ? { cocina: false, domicilios: false, mesero: false, facturacion: false } : {}) }))}>
              <b>{info.name} {locked ? <small className="text-xs font-normal">· No incluido en el plan</small> : <span className={`pos-pill ${on ? "green" : "muted"}`}>{on ? "Activo" : "Inactivo"}</span>}{mp.soon && <small className="text-xs font-normal"> · en pruebas</small>}</b>
              <span>{mp.desc || info.desc}</span>
              <span className="font-semibold text-foreground">{info.key === "facturacion" ? `+ ${fmt(mp.price)} / mes de gestión (Factus se paga aparte)` : `+ ${fmt(mp.price)} / mes`}</span>
            </button>
          );
        })}
      </div>
      <p className="text-sm">Mensualidad de módulos: <b>{fmt(modulesMonthly(m, pr))}</b>{pr.pack.modules.length >= 2 ? ` · Paquete ${pr.pack.name} (${pr.pack.modules.map((k) => MODULE_INFO.find((i) => i.key === k)?.name ?? k).join(", ")}): ${fmt(pr.pack.price)} / mes` : ""}. Se suma a la mensualidad del plan.</p>
      {(m.cocina || m.domicilios || m.mesero || m.facturacion) && !m.caja && <p className="text-sm text-destructive">Pantalla de cocina, Domicilios, Mesero y Facturación electrónica necesitan el módulo Caja.</p>}
      <div><button className="btn-fire sm" disabled={!changed || save.isPending || ((m.cocina || m.domicilios || m.mesero || m.facturacion) && !m.caja)} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : "Guardar módulos"}</button></div>
    </article>
  );
}
