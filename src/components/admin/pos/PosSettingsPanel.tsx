import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Plus, Printer, RefreshCw, Save, Search, Trash2 } from "lucide-react";
import { DEFAULT_POS, type PosSettings } from "@/lib/pos";
import { MAX_TABLE, MAX_ZONES, tableList, zonesError } from "@/lib/mesas";
import { connectorStatus, listSystemPrinters, loadPrinters, printTicket, ROLE_NAME, savePrinters, type ConnectorStatus, type PrinterConfig, type PrinterRole, type PrinterTarget } from "@/lib/printing";
import { testTicket } from "@/lib/tickets";
import { POS_SETTINGS_KEY, usePosCall, usePosSettings } from "./shared";

function Toggle({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <div className={`flex items-start gap-3 ${disabled ? "opacity-50" : ""}`}>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="mt-0.5 inline-flex shrink-0"><span className={`adm-switch ${on ? "on" : ""}`} /></button>
      <div className="min-w-0"><p className="text-sm font-semibold">{label}</p>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>
    </div>
  );
}

/** Restaurant settings for caja (Administrador / Propietario) plus this computer's printers. */
export function PosSettingsPanel() {
  const settings = usePosSettings();
  const call = usePosCall();
  const qc = useQueryClient();
  const [p, setP] = useState<PosSettings>(DEFAULT_POS);
  useEffect(() => { if (settings.data) setP({ ...DEFAULT_POS, ...settings.data.pos }); }, [settings.data]);
  const save = useMutation({
    mutationFn: () => call({ action: "setPos", pos: { ...p, headerLines: p.headerLines.map((l) => l.trim()).filter(Boolean).slice(0, 4), prefix: p.prefix.toUpperCase() } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: POS_SETTINGS_KEY }); qc.invalidateQueries({ queryKey: ["pos-queue"] }); qc.invalidateQueries({ queryKey: ["menu-rows"] }); toast.success("Ajustes guardados"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const modules = settings.data?.modules;
  const set = <K extends keyof PosSettings>(k: K, v: PosSettings[K]) => setP((x) => ({ ...x, [k]: v }));

  if (settings.isLoading) return <section className="pos-wrap"><p className="py-10 text-center text-muted-foreground">Cargando…</p></section>;
  return (
    <section className="pos-wrap space-y-5">
      <div className="pos-card space-y-4">
        <h3 className="pos-h !mb-0">Caja y cocina</h3>
        <Toggle on={p.kitchenScreen && !!modules?.cocina} disabled={!modules?.cocina} onChange={(v) => set("kitchenScreen", v)}
          label="Tengo pantalla en cocina (tablet o televisor)"
          hint={modules?.cocina ? "Encendido: las comandas aparecen en la pestaña Cocina con Pendiente · En preparación · Terminado. Apagado: solo comanda impresa y la caja marca «Terminado»." : "Requiere el módulo «Pantalla de cocina». Pídeselo a tu proveedor."} />
        {p.kitchenScreen && modules?.cocina && <Toggle on={p.printWithScreen} onChange={(v) => set("printWithScreen", v)} label="Imprimir la comanda también en papel" hint="Útil como respaldo si la pantalla falla." />}
        {modules?.domicilios && <Toggle on={p.dispatchTicket} onChange={(v) => set("dispatchTicket", v)} label="Imprimir ticket de despacho al asignar domiciliario" hint="Dirección, teléfono, lo que hay que cobrar y el cambio. Se grapa a la bolsa." />}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Nombre del documento
            <select className="adm-field mt-1" value={p.docLabel} onChange={(e) => set("docLabel", e.target.value as PosSettings["docLabel"])}>
              <option>Comprobante de caja</option><option>Comprobante de venta</option>
            </select>
          </label>
          <label className="text-sm">Prefijo del consecutivo
            <input className="adm-field mt-1 uppercase" maxLength={10} value={p.prefix} onChange={(e) => set("prefix", e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} />
            <span className="text-xs text-muted-foreground">Ejemplo: {p.prefix ? `${p.prefix}-` : ""}000123</span>
          </label>
        </div>
        <label className="block text-sm">Encabezado del ticket (hasta 4 líneas: NIT, dirección, teléfono…)
          <textarea className="adm-field mt-1" rows={3} value={p.headerLines.join("\n")} onChange={(e) => set("headerLines", e.target.value.split("\n").slice(0, 4))} />
        </label>
        <label className="block text-sm">Mensaje al final del ticket
          <input className="adm-field mt-1" maxLength={80} value={p.footer} onChange={(e) => set("footer", e.target.value)} />
        </label>
        <div className="text-sm">Opciones de propina voluntaria
          <div className="mt-1 flex flex-wrap gap-2">
            {[3, 5, 8, 10, 12, 15].map((pct) => {
              const on = p.tipOptions.includes(pct);
              return <button key={pct} type="button" className={`qr-seg ${on ? "on" : ""}`} aria-pressed={on}
                onClick={() => set("tipOptions", on ? p.tipOptions.filter((x) => x !== pct) : [...p.tipOptions, pct].sort((a, b) => a - b).slice(-3))}>{pct}%</button>;
            })}
          </div>
          <span className="text-xs text-muted-foreground">Hasta 3. El cliente también puede escribir otro valor o no dejar propina.</span>
        </div>
        {modules?.mesero && <TablesEditor p={p} set={set} />}
        <button className="btn-fire !py-2.5" disabled={save.isPending || !p.tipOptions.length || (!!modules?.mesero && !!zonesError(p.tableZones))} onClick={() => save.mutate()}><Save size={16} /> Guardar ajustes</button>
      </div>
      <PrintersCard />
    </section>
  );
}

/** Mesero: dining-room zones with their table numbers (the waiter's map). */
function TablesEditor({ p, set }: { p: PosSettings; set: <K extends keyof PosSettings>(k: K, v: PosSettings[K]) => void }) {
  const zones = p.tableZones;
  const error = zonesError(zones);
  const num = (v: string) => Math.min(MAX_TABLE, Number(v.replace(/\D/g, "")) || 0);
  const update = (i: number, patch: Partial<(typeof zones)[number]>) => set("tableZones", zones.map((z, k) => (k === i ? { ...z, ...patch } : z)));
  const last = zones.reduce((m, z) => Math.max(m, z.to), 0);
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <p className="text-sm font-semibold">Mesas (módulo Mesero)</p>
      <p className="text-xs text-muted-foreground">Zonas del local y el número de sus mesas. Así se arma el mapa del mesero. Usa los mismos números de los QR de mesa.</p>
      {zones.map((z, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <input aria-label="Nombre de la zona" className="adm-field !w-auto min-w-0 flex-1" placeholder="Salón" maxLength={20} value={z.name} onChange={(e) => update(i, { name: e.target.value })} />
          <label className="inline-flex items-center gap-1 text-sm">Mesas <input aria-label="Primera mesa" className="adm-field !w-16 text-center" inputMode="numeric" value={z.from || ""} onChange={(e) => update(i, { from: num(e.target.value) })} /></label>
          <label className="inline-flex items-center gap-1 text-sm">a <input aria-label="Última mesa" className="adm-field !w-16 text-center" inputMode="numeric" value={z.to || ""} onChange={(e) => update(i, { to: num(e.target.value) })} /></label>
          {zones.length > 1 && <button type="button" className="icon-btn" aria-label="Quitar zona" onClick={() => set("tableZones", zones.filter((_, k) => k !== i))}><Trash2 size={16} /></button>}
        </div>
      ))}
      {zones.length < MAX_ZONES && last < MAX_TABLE && <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary" onClick={() => set("tableZones", [...zones, { name: "", from: last + 1, to: Math.min(MAX_TABLE, last + 6) }])}><Plus size={15} /> Agregar zona</button>}
      <p className={`text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>{error ?? `${tableList(zones).length} mesas en total.`}</p>
    </div>
  );
}

function TargetEditor({ role, value, printers, onChange }: { role: PrinterRole; value: PrinterTarget | null; printers: { name: string; default: boolean }[]; onChange: (t: PrinterTarget | null) => void }) {
  const kind = value?.type ?? "none";
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <p className="text-sm font-semibold">{ROLE_NAME[role]}</p>
      <div className="flex flex-wrap gap-2">
        <select aria-label={`Tipo de impresora para ${ROLE_NAME[role]}`} className="adm-field !w-auto" value={kind} onChange={(e) => {
          const k = e.target.value;
          onChange(k === "none" ? null : k === "network" ? { type: "network", host: "", port: 9100 } : { type: "system", name: printers.find((x) => x.default)?.name ?? printers[0]?.name ?? "" });
        }}>
          <option value="none">{role === "dispatch" ? "La misma de comprobantes" : "Sin asignar (ventana del navegador)"}</option>
          <option value="system">Impresora de este computador (USB)</option>
          <option value="network">Impresora de red (IP)</option>
        </select>
        {value?.type === "system" && (
          <select aria-label="Impresora" className="adm-field !w-auto flex-1" value={value.name} onChange={(e) => onChange({ type: "system", name: e.target.value })}>
            {!printers.some((x) => x.name === value.name) && <option value={value.name}>{value.name || "Busca las impresoras primero"}</option>}
            {printers.map((x) => <option key={x.name} value={x.name}>{x.name}{x.default ? " (predeterminada)" : ""}</option>)}
          </select>
        )}
        {value?.type === "network" && <>
          <input aria-label="Dirección IP" className="adm-field !w-40" placeholder="192.168.1.50" value={value.host} onChange={(e) => onChange({ ...value, host: e.target.value.trim() })} />
          <input aria-label="Puerto" className="adm-field !w-24" inputMode="numeric" value={value.port} onChange={(e) => onChange({ ...value, port: Number(e.target.value.replace(/\D/g, "")) || 9100 })} />
        </>}
      </div>
    </div>
  );
}

function PrintersCard() {
  const [cfg, setCfg] = useState<PrinterConfig>(() => loadPrinters());
  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [printers, setPrinters] = useState<{ name: string; default: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const update = (patch: Partial<PrinterConfig>) => setCfg((c) => { const n = { ...c, ...patch }; savePrinters(n); return n; });
  const check = async () => {
    setBusy(true);
    const st = await connectorStatus(cfg);
    setStatus(st);
    if (st.ok) {
      try { setPrinters(await listSystemPrinters(cfg)); } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudieron listar"); }
      if (!cfg.useConnector) update({ useConnector: true });
    }
    setBusy(false);
  };
  useEffect(() => { void check(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const test = async (role: PrinterRole) => {
    try { const r = await printTicket(role, testTicket(ROLE_NAME[role]), { copies: 1 }); toast.success(r.via === "connector" ? "Prueba enviada a la impresora" : "Se abrió la impresión del navegador"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo imprimir"); }
  };

  return (
    <div className="pos-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="pos-h !mb-0"><Printer size={18} /> Impresoras de este computador</h3>
        <span className={`pos-pill ${status?.ok ? "green" : "red"}`}>{status == null ? "Revisando…" : status.ok ? `Conector activo · v${status.version}` : "Conector no detectado"}</span>
      </div>
      <p className="text-sm text-muted-foreground">Cada computador guarda sus propias impresoras. Con el conector, los tickets salen directo y sin ventanas; sin él, se abre la impresión del navegador.</p>
      {!status?.ok && (
        <div className="rounded-xl border border-dashed p-4 text-sm space-y-2">
          <p><b>1.</b> Descarga e instala el conector en el computador de caja (Windows): descomprime el ZIP y abre <b>Instalar.cmd</b>.</p>
          <p><b>2.</b> Vuelve aquí y toca <b>Buscar impresoras</b>. Si Chrome pregunta por acceso a la red local, elige <b>Permitir</b>.</p>
          <a className="btn-fire !inline-flex !py-2.5" href="/downloads/Conector-Impresoras-MenuyApp.zip" download><Download size={16} /> Descargar conector (Windows)</a>
        </div>
      )}
      <button className="pos-btn" onClick={check} disabled={busy}>{busy ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />} Buscar impresoras</button>
      <div className="grid gap-3">
        {(["receipt", "kitchen", "dispatch"] as const).map((role) => (
          <div key={role} className="space-y-2">
            <TargetEditor role={role} value={cfg.targets[role]} printers={printers} onChange={(t) => update({ targets: { ...cfg.targets, [role]: t } })} />
            <div className="flex flex-wrap items-center gap-3 pl-1 text-sm">
              <label className="inline-flex items-center gap-2">Papel
                <select className="adm-field !w-auto !py-1" value={cfg.width[role]} onChange={(e) => update({ width: { ...cfg.width, [role]: Number(e.target.value) as 48 | 32 } })}>
                  <option value={48}>80 mm</option><option value={32}>58 mm</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-2">Copias
                <select className="adm-field !w-auto !py-1" value={cfg.copies[role]} onChange={(e) => update({ copies: { ...cfg.copies, [role]: Number(e.target.value) } })}>
                  {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <button className="pos-btn" onClick={() => void test(role)}><Printer size={14} /> Imprimir prueba</button>
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3 text-sm">
        <Toggle on={cfg.autoCut} onChange={(v) => update({ autoCut: v })} label="Corte automático" />
        <Toggle on={cfg.openDrawer} onChange={(v) => update({ openDrawer: v })} label="Abrir cajón monedero" hint="Al cobrar en efectivo." />
        <label className="text-sm">Acentos y eñes
          <select className="adm-field mt-1" value={cfg.codePage} onChange={(e) => update({ codePage: e.target.value as PrinterConfig["codePage"] })}>
            <option value="pc850">PC850 (la mayoría)</option><option value="pc858">PC858</option><option value="ascii">Sin acentos</option>
          </select>
        </label>
      </div>
    </div>
  );
}
