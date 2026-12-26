import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, ImageUp, KeyRound } from "lucide-react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { readPhoto } from "@/components/admin/readImage";
import { ACCOUNT_TYPES, availableIn, DINER_PAY_IDS, FIELD_LABEL, missing, payDef, type DinerPayConfig, type DinerPayId, type FieldKey, type PayData, type PayKind } from "@/lib/diner-pay";
import { dinerPayAdmin } from "@/lib/diner-pay.functions";

const KEY = ["diner-pay"] as const;
const GROUPS: { title: string; text: string; kinds: PayKind[] }[] = [
  { title: "Transferencias y billeteras", text: "Tu cliente ve estos datos al enviar el pedido y te manda el comprobante por WhatsApp.", kinds: ["account"] },
  { title: "Pago en línea", text: "Tarjetas, PSE y cuotas. Necesitas una cuenta con la empresa de pagos; ella te cobra su comisión.", kinds: ["wompi", "link"] },
  { title: "En persona", text: "El cliente paga en el local o al recibir.", kinds: ["local"] },
];
const fail = (e: unknown) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); };

/** «Medios de pago» module: the restaurant fills in its own data and turns on what it accepts. */
export function DinerPayPanel() {
  const call = useServerFn(dinerPayAdmin), qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => call({ data: { action: "get" } }) });
  const [cfg, setCfg] = useState<DinerPayConfig | null>(null), [ask, setAsk] = useState(false);
  const saved = q.data ? JSON.stringify(q.data.config) : "";
  useEffect(() => { if (saved) setCfg(JSON.parse(saved) as DinerPayConfig); }, [saved]);
  const save = useMutation({ mutationFn: () => call({ data: { action: "save", config: cfg! } }), onSuccess: (r) => { qc.setQueryData(KEY, r); toast.success("Listo. Tus clientes ya ven estos medios de pago."); }, onError: fail });
  if (!q.data || !cfg) return <section className="pos-card">{q.isError ? (q.error as Error).message : "Cargando…"}</section>;
  const ids = availableIn(q.data.country), keys = !!q.data.wompi, dirty = JSON.stringify(cfg) !== saved;
  const set = (k: DinerPayId, x: Partial<PayData>) => setCfg((c) => ({ ...c!, [k]: { ...c![k], ...x } }));
  const bad = ids.find((k) => cfg[k].on && missing(k, cfg[k], keys)), none = !ids.some((k) => cfg[k].on);
  const changed = DINER_PAY_IDS.filter((k) => JSON.stringify(cfg[k]) !== JSON.stringify(q.data.config[k])).map((k) => payDef(k).name);
  return (
    <section className="dpay">
      <p className="ed-help">Enciende lo que recibes y escribe tus datos. El dinero llega directo a tus cuentas: MenuyApp no lo toca.</p>
      {GROUPS.map((g) => { const list = ids.filter((k) => g.kinds.includes(payDef(k).kind)); return list.length > 0 && (
        <div key={g.title} className="pos-card"><h2>{g.title}</h2><p className="ed-help">{g.text}</p>
          {list.map((k) => <Method key={k} k={k} x={cfg[k]} wait={missing(k, cfg[k], keys)} set={(x) => set(k, x)}>{payDef(k).kind === "wompi" && <Wompi data={q.data} />}</Method>)}</div>); })}
      <div className="dpay-save">
        {bad ? <p role="alert">{payDef(bad).name}: {missing(bad, cfg[bad], keys)}</p> : none ? <p>No tienes ninguno encendido: tus clientes verán los de siempre, sin datos para pagar.</p> : null}
        <button type="button" className="btn-fire" disabled={!dirty || !!bad || save.isPending} onClick={() => setAsk(true)}>{save.isPending ? "Guardando…" : "Guardar medios de pago"}</button>
        {dirty && <button type="button" className="btn-ghost" onClick={() => setCfg(q.data.config)}>Descartar</button>}
      </div>
      <ConfirmDialog open={ask} title="¿Guardar los medios de pago?" text={`Revisa bien los números: ahí te pagarán tus clientes. Cambia: ${changed.join(", ")}.`} confirmLabel="Guardar" onConfirm={() => { setAsk(false); save.mutate(); }} onCancel={() => setAsk(false)} />
    </section>
  );
}

function Method({ k, x, wait, set, children }: { k: DinerPayId; x: PayData; wait: string; set: (x: Partial<PayData>) => void; children?: React.ReactNode }) {
  const d = payDef(k);
  const field = (f: FieldKey) => {
    const label = d.label?.[f] ?? FIELD_LABEL[f];
    // Another number never keeps the QR of the previous one.
    const change = (v: string) => set({ [f]: v, ...(f === "number" ? { qr: "" } : {}) });
    return <label key={f} className={`sa-field ${f === "url" || f === "note" ? "wide" : ""}`}><span>{label}</span>
      {f === "type" ? <select className="adm-field" value={x.type} onChange={(e) => change(e.target.value)}><option value="">Elige…</option>{ACCOUNT_TYPES.map((o) => <option key={o}>{o}</option>)}</select>
        : <input className="adm-field" autoComplete="off" inputMode={f === "url" ? "url" : undefined} maxLength={f === "url" ? 400 : f === "note" ? 120 : f === "bank" ? 40 : f === "doc" ? 30 : 80} placeholder={d.hint?.[f]} value={x[f]} onChange={(e) => change(e.target.value)} />}</label>;
  };
  return (
    <div className={`dpay-row ${x.on ? "on" : ""}`}>
      <button type="button" role="switch" aria-checked={x.on} aria-label={d.name} onClick={() => set({ on: !x.on })}><span className={`adm-switch ${x.on ? "on" : ""}`} /><span><b>{d.name}</b><small>{d.help}</small></span></button>
      {x.on && <div className="dpay-body">
        {d.fields.length > 0 && <div className="sa-grid">{d.fields.map(field)}</div>}
        {d.qr && <div className="dpay-qr">{x.qr && <img src={x.qr} alt={`QR de ${d.name}`} />}
          <label className="btn-ghost sm"><ImageUp size={15} /> {x.qr ? "Cambiar QR" : "Subir mi QR"}<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) readPhoto(f, 900).then((qr) => set({ qr })).catch(fail); }} /></label>
          {x.qr && <button type="button" className="btn-ghost sm" onClick={() => set({ qr: "" })}>Quitar</button>}<small>Opcional. Recorta la imagen para que se vea solo el código.</small></div>}
        {children}
        {wait && <p className="dpay-wait">{wait}</p>}
      </div>}
    </div>
  );
}

function Wompi({ data }: { data: { wompi: { test: boolean; end: string } | null; webhook: string } }) {
  const call = useServerFn(dinerPayAdmin), qc = useQueryClient(), [f, setF] = useState({ pub: "", integrity: "", events: "" }), [open, setOpen] = useState(!data.wompi), [drop, setDrop] = useState(false);
  const done = (msg: string) => (r: Awaited<ReturnType<typeof call>>) => { qc.setQueryData(KEY, r); setF({ pub: "", integrity: "", events: "" }); setOpen(!r.wompi); toast.success(msg); };
  const save = useMutation({ mutationFn: () => call({ data: { action: "keys", ...f } }), onSuccess: done("Claves guardadas y cifradas"), onError: fail });
  const del = useMutation({ mutationFn: () => call({ data: { action: "dropKeys" } }), onSuccess: done("Claves borradas"), onError: fail });
  const row = (k: keyof typeof f, label: string, ph: string) => <label className="sa-field"><span>{label}</span><input className="adm-field" type={k === "pub" ? "text" : "password"} autoComplete="new-password" placeholder={ph} value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} /></label>;
  return (
    <div className="dpay-keys">
      {data.wompi && <p><KeyRound size={16} /> Claves guardadas (…{data.wompi.end}){data.wompi.test && <b> · de prueba: los pagos no son reales</b>}</p>}
      {open ? <><ol><li>Entra a tu cuenta en <a className="underline" href="https://comercios.wompi.co" target="_blank" rel="noopener noreferrer">comercios.wompi.co</a> y abre «Desarrolladores».</li><li>En «URL de eventos» pega esta dirección:<code>{data.webhook}</code><button type="button" className="btn-ghost sm" onClick={() => { navigator.clipboard.writeText(data.webhook).then(() => toast.success("Dirección copiada")).catch(() => toast.error("Mantén presionada la dirección para copiarla")); }}><Copy size={15} /> Copiar</button></li><li>Copia aquí tus tres claves. Se guardan cifradas y no se vuelven a mostrar.</li></ol>
        <div className="sa-grid">{row("pub", "Llave pública", "pub_prod_…")}{row("integrity", "Secreto de integridad", "prod_integrity_…")}{row("events", "Secreto de eventos", "prod_events_…")}</div>
        <button type="button" className="btn-fire sm" disabled={!f.pub || !f.integrity || !f.events || save.isPending} onClick={() => save.mutate()}>Guardar claves</button></>
        : <div className="dpay-qr"><button type="button" className="btn-ghost sm" onClick={() => setOpen(true)}>Cambiar claves</button><button type="button" className="btn-ghost sm" onClick={() => setDrop(true)}>Borrar claves</button></div>}
      <ConfirmDialog open={drop} title="¿Borrar las claves de Wompi?" text="Tus clientes dejarán de ver el pago en línea." confirmLabel="Borrar" onConfirm={() => { setDrop(false); del.mutate(); }} onCancel={() => setDrop(false)} />
    </div>
  );
}
