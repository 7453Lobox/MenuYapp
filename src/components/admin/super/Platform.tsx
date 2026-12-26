import { ProofLink } from "./Pending";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_PRICING, MODULE_KEYS, MODULE_NAME, type ModuleKey } from "@/lib/billing";
import type { Backup } from "@/lib/control";
import { usePricingAdmin } from "@/components/admin/PricingPanel";
import { cop } from "@/lib/money";
import { Card, fail, Loading, num, Stats, useAsk, useControl, when } from "./shared";

const METHOD: Record<string, string> = { breb: "Bre-B", wompi: "Wompi", promocion: "Promoción" }, STATE: Record<string, [string, string]> = { paid: ["Pagado", "add"], pending: ["Por confirmar", "edit"], failed: ["Rechazado", "alert"], cancelled: ["Cancelado", "info"] };
export function Payments() {
  const q = useAsk("payments", { action: "payments" }), [text, setText] = useState(""), [state, setState] = useState("");
  if (!q.data) return <Loading error={q.isError} />;
  const n = text.trim().toLowerCase(), all = q.data.payments, list = all.filter((p) => (!state || p.status === state) && (!n || `${p.restaurant} ${p.concept} ${p.reference} ${p.no}`.toLowerCase().includes(n))), paid = all.filter((p) => p.status === "paid" && p.method !== "promocion"), month = new Date().toISOString().slice(0, 7);
  return <><Stats list={[{ n: cop(paid.filter((p) => (p.paid ?? p.created).startsWith(month)).reduce((s, p) => s + p.amount, 0)), label: "recibido este mes" }, { n: cop(paid.reduce((s, p) => s + p.amount, 0)), label: "recibido en total" }, { n: num(paid.length), label: "pagos confirmados" }]} />
    <div className="su-filters"><label className="su-f grow"><span>Buscar</span><input className="adm-field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Restaurante, concepto o referencia" /></label><label className="su-f"><span>Estado</span><select className="adm-field" value={state} onChange={(e) => setState(e.target.value)}><option value="">Todos</option>{[...new Set(all.map((p) => p.status))].map((k) => <option key={k} value={k}>{STATE[k]?.[0] ?? k}</option>)}</select></label></div>
    {!list.length ? <p className="su-none">No hay pagos con esos filtros.</p> : <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Fecha</th><th>Restaurante</th><th>Concepto</th><th>Medio</th><th>Valor</th><th>Estado</th></tr></thead><tbody>{list.map((p) => <tr key={p.reference}><td data-l="Fecha">{when(p.paid ?? p.created)}</td><td data-l="Restaurante"><b>{p.restaurant}</b></td><td data-l="Concepto">{p.concept}<small>{p.reference}</small>{p.proof && <ProofLink reference={p.reference} stamp={p.proof} restaurant={p.restaurant} />}</td><td data-l="Medio">{METHOD[p.method] ?? p.method}</td><td data-l="Valor">{cop(p.amount)}</td><td data-l="Estado"><span className={`su-tag ${STATE[p.status]?.[1] ?? "info"}`}>{p.review === "cancelled" ? "Cancelado" : STATE[p.status]?.[0] ?? p.status}</span></td></tr>)}</tbody></table></div>}</>;
}
const SHORT: Record<ModuleKey, string> = { caja: "Caja", cocina: "Cocina", mesero: "Mesero", domicilios: "Domicilios", facturacion: "Factura electrónica", ar: "3D y RA", pagos: "Medios de pago" };
export function Modules() {
  const q = useAsk("modules", { action: "modules" }), call = useControl(), qc = useQueryClient(), pr = usePricingAdmin().data?.pricing ?? DEFAULT_PRICING, [text, setText] = useState(""), [ask, setAsk] = useState<{ slug: string; name: string; key: ModuleKey; on: boolean } | null>(null);
  const m = useMutation({ mutationFn: (d: { slug: string; key: ModuleKey; on: boolean }) => call({ data: { action: "setModule", ...d } }), onSuccess: (r) => { qc.setQueryData(["control", { action: "modules" }], r); toast.success("Módulo actualizado. El restaurante lo ve al instante."); }, onError: fail });
  if (!q.data) return <Loading error={q.isError} />;
  const list = q.data.list, shown = list.filter((r) => !text.trim() || r.name.toLowerCase().includes(text.trim().toLowerCase()));
  return <><p className="su-lead">Enciende lo que cada restaurante contrató. Sus pestañas aparecen o se ocultan de inmediato. La mensualidad se ajusta en su próximo cobro.</p>
    <Stats list={MODULE_KEYS.map((k) => ({ n: num(list.filter((r) => r.on[k]).length), label: SHORT[k], note: `${cop(pr.modules[k].price)} / mes` }))} />
    <p className="su-hint"><CircleAlert size={18} /> Factura electrónica: al encenderla, el dueño ve la pestaña «Facturación» para cargar sus datos y credenciales. En la web de ventas sigue como «próximamente» hasta que la probemos con la DIAN.</p>
    <div className="su-filters"><label className="su-f grow"><span>Buscar</span><input className="adm-field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Nombre del restaurante" /></label></div>
    {ask && <div className="su-ask" role="alertdialog" aria-label="Confirmar"><p>¿Apagar {MODULE_NAME[ask.key]} en {ask.name}?{ask.key === "caja" && " También se apagan cocina, mesero, domicilios y factura."} Sus datos no se borran.</p><button type="button" className="btn-fire sm" onClick={() => { m.mutate(ask); setAsk(null); }}>Sí, apagar</button><button type="button" className="btn-ghost sm" onClick={() => setAsk(null)}>Cancelar</button></div>}
    {!shown.length ? <p className="su-none">No hay restaurantes.</p> : <div className="su-scroll"><table className="su-table cards mods"><thead><tr><th>Restaurante</th>{MODULE_KEYS.map((k) => <th key={k}>{SHORT[k]}</th>)}</tr></thead><tbody>{shown.map((r) => <tr key={r.slug}><td data-l="Restaurante"><b>{r.name}</b><small>{r.plan === "multi" ? "Multi-Sedes" : r.plan === "pro" ? "Pro" : "Esencial"}</small></td>{MODULE_KEYS.map((k) => { const no = !r.on[k] && !(pr.modules[k].plans as string[]).includes(r.plan); return <td key={k} data-l={SHORT[k]}><button type="button" role="switch" aria-checked={r.on[k]} aria-label={`${MODULE_NAME[k]} en ${r.name}`} disabled={no || m.isPending} title={no ? "No está en su plan" : undefined} onClick={() => (r.on[k] ? setAsk({ slug: r.slug, name: r.name, key: k, on: false }) : m.mutate({ slug: r.slug, key: k, on: true }))}><span className={`adm-switch ${r.on[k] ? "on" : ""}`} /></button>{k === "facturacion" && r.on[k] && <small>{r.invoiceReady ? "Datos cargados" : "Faltan sus datos"}</small>}</td>; })}</tr>)}</tbody></table></div>}</>;
}
const DAY = 86_400_000;
/** Says whether the last copy is recent and whether it left the server. */
export function BackupState({ b, full = false }: { b: Backup | null; full?: boolean }) {
  const old = !b || Date.now() - Date.parse(b.at) > 1.5 * DAY, far = !b?.cloudAt || Date.now() - Date.parse(b.cloudAt) > 1.5 * DAY, bad = old || !b.ok || b.cloud !== "ok" || far;
  if (!bad && !full) return null;
  const text = !b ? "Todavía no se ha hecho ninguna copia automática." : !b.ok ? `La última copia falló (${when(b.at)}). ${b.error ?? ""}` : old ? `La última copia es del ${when(b.at)}: la copia diaria dejó de funcionar.` : b.cloud === "off" ? `Copia del ${when(b.at)} guardada solo en este servidor. Si el servidor se daña, se pierde.` : b.cloud === "fail" || far ? `La copia no pudo subir a Cloudflare. ${b.cloudAt ? `La última que subió es del ${when(b.cloudAt)}.` : ""} ${b.error ?? ""}` : `Última copia: ${when(b.at)} · ${num(Math.max(1, Math.round(b.size / 1048576)))} MB · cifrada y guardada fuera del servidor.`;
  return <p className={`su-seal ${bad ? (b?.ok && !old && b.cloud === "off" ? "mid" : "bad") : ""}`} role="status">{bad ? <CircleAlert size={19} /> : <CircleCheck size={19} />}<span>{text}</span></p>;
}
export function System() {
  const q = useAsk("system", { action: "system" }), d = q.data;
  if (!d) return <Loading error={q.isError} />;
  return <><Stats list={[{ n: num(d.databaseMb), label: "MB en la base de datos" }, { n: num(d.memoryMb), label: "MB de memoria en uso" }, { n: d.ai.on ? `${num(d.ai.uses)} / ${num(d.ai.limit)}` : "Apagada", label: "usos de inteligencia artificial este mes", note: d.ai.on ? `cerca de US$${d.ai.usd.toFixed(2)}` : undefined }]} />
    <Card title="Copias de seguridad"><BackupState b={d.backup} full /></Card>
    <Card title="Qué está conectado" note="Lo que falta se activa poniendo la clave en el archivo .env del servidor. Las claves nunca se ven aquí."><ul className="su-checks">{d.checks.map((c) => <li key={c.name} className={c.ok ? "ok" : ""}>{c.ok ? <CircleCheck size={19} /> : <CircleAlert size={19} />}<span>{c.name}<small>{c.ok ? "Listo" : `Falta: ${c.help}`}</small></span></li>)}</ul></Card>
    <div className="su-two"><Card title="Datos guardados"><table className="su-table small"><tbody>{d.tables.map((t) => <tr key={t.name}><td>{t.name}</td><td>{num(t.n)}</td></tr>)}</tbody></table></Card>
      <Card title="Servidor"><table className="su-table small"><tbody>{d.version && <tr><td>Versión instalada</td><td>{d.version}</td></tr>}<tr><td>Encendido desde</td><td>{when(d.since)}</td></tr><tr><td>Node</td><td>{d.node}</td></tr><tr><td>Base de datos</td><td>{d.database}</td></tr><tr><td>Buscadores como Google</td><td>{d.hidden ? "Oculto (dirección de prueba)" : "Visible"}</td></tr></tbody></table></Card></div></>;
}
