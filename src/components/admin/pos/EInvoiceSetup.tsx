import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileCheck2, PlugZap } from "lucide-react";
import { DEFAULT_EINVOICE, PROVIDERS, resolutionWarnings, type EInvoiceConfig } from "@/lib/einvoice";
import { usePosCall, usePosSettings } from "./shared";

type Range = { id: number; document: string; prefix: string; resolution: string; from: number; to: number; current: number; startDate: string; endDate: string };
const KEY = ["einvoice-setup"] as const;
const day = (s: string) => (s ? s.slice(0, 10) : "");

/** SuperAdmin, and the owner once the Super Admin turns the module on: provider, credentials (kept encrypted), numbering resolution, issuer and tax of the electronic invoice. */
export function EInvoiceSetup() {
  const call = usePosCall();
  const qc = useQueryClient();
  const settings = usePosSettings();
  const q = useQuery({
    queryKey: KEY,
    queryFn: async () => { const r = await call({ action: "einvoiceSetup" }); if (r?.kind !== "einvoiceSetup") throw new Error("Sin datos"); return r; },
  });
  const [cfg, setCfg] = useState<EInvoiceConfig>(DEFAULT_EINVOICE);
  const [sec, setSec] = useState({ username: "", password: "", clientId: "", clientSecret: "" });
  const [ranges, setRanges] = useState<Range[] | null>(null);
  useEffect(() => { if (q.data) setCfg(q.data.config); }, [q.data]);
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo completar");
  const saveCfg = useMutation({
    mutationFn: () => call({ action: "setEinvoiceConfig", config: { ...cfg, provider: "factus" } }),
    onSuccess: (r) => { if (r?.kind === "einvoiceSetup") qc.setQueryData(KEY, r); toast.success("Configuración de facturación guardada"); },
    onError: fail,
  });
  const saveSec = useMutation({
    mutationFn: () => call({ action: "setEinvoiceSecrets", ...sec }),
    onSuccess: (r) => { if (r?.kind === "einvoiceSetup") qc.setQueryData(KEY, r); setSec({ username: "", password: "", clientId: "", clientSecret: "" }); toast.success("Credenciales guardadas cifradas"); },
    onError: fail,
  });
  const test = useMutation({
    mutationFn: () => call({ action: "einvoiceTest" }),
    onSuccess: (r) => { if (r?.kind === "ranges") { setRanges(r.ranges); toast.success(`Conexión correcta: ${r.ranges.length} rangos activos`); } },
    onError: fail,
  });
  const useRange = (r: Range) => setCfg((c) => r.document === "22" || /nota/i.test(r.document)
    ? { ...c, creditRangeId: r.id }
    : { ...c, rangeId: r.id, resolution: { number: r.resolution, prefix: r.prefix, from: r.from, to: r.to, startDate: day(r.startDate), endDate: day(r.endDate) } });

  if (!q.data) return <article className="sa-card"><h3><FileCheck2 size={19} /> Facturación electrónica</h3><p>{q.error ? (q.error as Error).message : "Cargando…"}</p></article>;
  const d = q.data;
  const on = !!settings.data?.modules.facturacion;
  const changed = JSON.stringify(d.config) !== JSON.stringify(cfg);
  const warn = resolutionWarnings(cfg.resolution, d.lastNumber);
  const set = <K extends keyof EInvoiceConfig>(k: K, v: EInvoiceConfig[K]) => setCfg((c) => ({ ...c, [k]: v }));
  const field = "adm-field w-full";
  return (
    <article className="sa-card">
      <h3><FileCheck2 size={19} /> Facturación electrónica</h3>
      <p>
        El sistema envía cada comprobante al proveedor tecnológico, que numera, firma y lo reporta a la DIAN. Si el proveedor no responde, la venta sigue y la factura queda pendiente para reintentar.
        {!on && <b> El módulo está inactivo: se activa en «Módulos contratados».</b>}
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm"><span className="font-semibold">Proveedor</span>
          <select className={field} value={cfg.provider} onChange={() => set("provider", "factus")}>
            {PROVIDERS.map((p) => <option key={p.key} value={p.key} disabled={!p.ready}>{p.name}{p.ready ? "" : " (próximamente)"}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm"><span className="font-semibold">Ambiente</span>
          <select className={field} value={cfg.environment} onChange={(e) => set("environment", e.target.value as EInvoiceConfig["environment"])}>
            <option value="sandbox">Pruebas (habilitación, sin validez fiscal)</option>
            <option value="production">Producción (facturas reales)</option>
          </select>
        </label>
      </div>

      <fieldset className="grid gap-2 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Credenciales del proveedor</legend>
        {!d.keyReady && <p className="text-sm text-destructive">Falta FE_SECRET_KEY en el .env del servidor: sin ella no se pueden guardar las credenciales.</p>}
        <p className="text-xs text-muted-foreground">{d.secrets.saved ? `Guardadas (usuario ${d.secrets.username}). Deja un campo vacío para conservar lo guardado.` : "Aún no hay credenciales guardadas."} Se guardan cifradas y nunca se vuelven a mostrar.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className={field} placeholder="Correo de usuario" autoComplete="off" value={sec.username} onChange={(e) => setSec({ ...sec, username: e.target.value })} />
          <input className={field} placeholder="Contraseña" type="password" autoComplete="new-password" value={sec.password} onChange={(e) => setSec({ ...sec, password: e.target.value })} />
          <input className={field} placeholder="Client ID" autoComplete="off" value={sec.clientId} onChange={(e) => setSec({ ...sec, clientId: e.target.value })} />
          <input className={field} placeholder="Client secret" type="password" autoComplete="new-password" value={sec.clientSecret} onChange={(e) => setSec({ ...sec, clientSecret: e.target.value })} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" disabled={!d.keyReady || saveSec.isPending || !Object.values(sec).some(Boolean)} onClick={() => saveSec.mutate()}>{saveSec.isPending ? "Guardando…" : "Guardar credenciales"}</button>
          <button className="btn-ghost" disabled={!d.secrets.saved || test.isPending} onClick={() => test.mutate()}><PlugZap size={15} /> {test.isPending ? "Probando…" : "Probar conexión"}</button>
        </div>
        {ranges && (
          <div className="grid gap-1.5">
            <p className="text-sm font-semibold">Rangos de numeración activos · elige el de facturas y el de notas crédito</p>
            {ranges.length === 0 && <p className="text-sm text-muted-foreground">El proveedor no tiene rangos activos.</p>}
            {ranges.map((r) => (
              <button key={r.id} type="button" onClick={() => useRange(r)} className={`sa-option text-left ${cfg.rangeId === r.id || cfg.creditRangeId === r.id ? "on" : ""}`}>
                <b>{r.prefix || "Sin prefijo"} · {r.document === "22" ? "Nota crédito" : r.document === "21" ? "Factura de venta" : `Documento ${r.document}`} <small className="font-normal">#{r.id}</small></b>
                <span>Resolución {r.resolution} · del {r.from} al {r.to} · actual {r.current}{r.endDate ? ` · vence ${day(r.endDate)}` : ""}</span>
              </button>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="grid gap-2 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Resolución DIAN (se imprime en el comprobante)</legend>
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-3">
          <input className={field} placeholder="No. de resolución" value={cfg.resolution.number} onChange={(e) => set("resolution", { ...cfg.resolution, number: e.target.value })} />
          <input className={field} placeholder="Prefijo" value={cfg.resolution.prefix} onChange={(e) => set("resolution", { ...cfg.resolution, prefix: e.target.value.toUpperCase() })} />
          <input className={field} placeholder="Rango desde" inputMode="numeric" value={cfg.resolution.from || ""} onChange={(e) => set("resolution", { ...cfg.resolution, from: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
          <input className={field} placeholder="Rango hasta" inputMode="numeric" value={cfg.resolution.to || ""} onChange={(e) => set("resolution", { ...cfg.resolution, to: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
          <label className="grid gap-0.5 text-xs">Desde<input className={field} type="date" value={cfg.resolution.startDate} onChange={(e) => set("resolution", { ...cfg.resolution, startDate: e.target.value })} /></label>
          <label className="grid gap-0.5 text-xs">Vence<input className={field} type="date" value={cfg.resolution.endDate} onChange={(e) => set("resolution", { ...cfg.resolution, endDate: e.target.value })} /></label>
        </div>
        <p className="text-xs text-muted-foreground">Rango de facturas: {cfg.rangeId ? `#${cfg.rangeId}` : "el único activo"} · Notas crédito: {cfg.creditRangeId ? `#${cfg.creditRangeId}` : "el único activo"}</p>
        {warn.map((w) => <p key={w} className="text-sm text-destructive">{w}</p>)}
      </fieldset>

      <fieldset className="grid gap-2 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Emisor e impuesto</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className={field} placeholder="Razón social" value={cfg.issuer.name} onChange={(e) => set("issuer", { ...cfg.issuer, name: e.target.value })} />
          <input className={field} placeholder="NIT (con dígito de verificación)" value={cfg.issuer.nit} onChange={(e) => set("issuer", { ...cfg.issuer, nit: e.target.value })} />
          <input className={field} placeholder="Dirección" value={cfg.issuer.address} onChange={(e) => set("issuer", { ...cfg.issuer, address: e.target.value })} />
          <input className={field} placeholder="Régimen" value={cfg.issuer.regime} onChange={(e) => set("issuer", { ...cfg.issuer, regime: e.target.value })} />
        </div>
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-3">
          <label className="grid gap-0.5 text-xs">Impuesto
            <select className={field} value={cfg.tax.kind} onChange={(e) => set("tax", { ...cfg.tax, kind: e.target.value as "inc" | "none" })}>
              <option value="inc">Impuesto al consumo</option>
              <option value="none">Sin impuesto</option>
            </select>
          </label>
          <label className="grid gap-0.5 text-xs">Tarifa %
            <input className={field} inputMode="decimal" disabled={cfg.tax.kind === "none"} value={cfg.tax.rate} onChange={(e) => set("tax", { ...cfg.tax, rate: Math.min(30, Math.max(0, Number(e.target.value.replace(",", ".")) || 0)) })} />
          </label>
          <label className="flex items-center gap-2 text-sm min-[400px]:col-span-2 sm:col-span-1">
            <input type="checkbox" checked={cfg.tax.included} disabled={cfg.tax.kind === "none"} onChange={(e) => set("tax", { ...cfg.tax, included: e.target.checked })} />
            Incluido en los precios de la carta
          </label>
        </div>
      </fieldset>

      <div><button className="btn-fire sm" disabled={!changed || saveCfg.isPending} onClick={() => saveCfg.mutate()}>{saveCfg.isPending ? "Guardando…" : "Guardar configuración"}</button></div>
    </article>
  );
}
