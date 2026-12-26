import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Clock, Copy, ImageOff, Mail, MessageCircle, Send, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_PRICING, MODULE_NAME } from "@/lib/billing";
import { fmt } from "@/lib/money";
import { MODULE_INFO } from "@/lib/pos";
import { DEFAULT_THANKS, dueAt, methodName, thanksText, type Thanks } from "@/lib/payment-notice";
import { paymentDesk } from "@/lib/payment-review.functions";
import type { PendingRow } from "@/lib/platform.functions";
import { ago, Card, fail, PLATFORM, usePlatform, when } from "./shared";

type Ask = { p: PendingRow; kind: "confirm" | "resend" | "reject" };
type Desk = Awaited<ReturnType<typeof paymentDesk>>;
type Sent = NonNullable<Desk["sent"]>;
const WHY = { resend: ["No se ve completo el comprobante.", "No se alcanza a leer el valor o la fecha.", "La captura es de otro pago."], reject: ["El dinero no aparece en nuestra cuenta.", "El valor recibido no coincide con el de tu plan.", "La transferencia aparece devuelta."] };

/** «Pagos por confirmar»: everything needed to decide, in one card per payment. */
export function Pending({ highlight }: { highlight?: string | undefined }) {
  const q = usePlatform(), qc = useQueryClient(), call = useServerFn(paymentDesk);
  const [ask, setAsk] = useState<Ask | null>(null), [note, setNote] = useState(""), [sent, setSent] = useState<{ kind: Ask["kind"]; s: Sent } | null>(null);
  const m = useMutation({
    mutationFn: (d: Ask) => call({ data: d.kind === "confirm" ? { action: "confirm", reference: d.p.reference } : { action: d.kind, reference: d.p.reference, note } }),
    onSuccess: (r, d) => { setAsk(null); setNote(""); if (r.sent) setSent({ kind: d.kind, s: r.sent }); toast.success(d.kind === "confirm" ? "Pago confirmado. El plan ya quedó activo." : d.kind === "resend" ? "El restaurante ya ve que necesitas otra captura." : "Pago rechazado. El restaurante ya ve el motivo."); void qc.invalidateQueries({ queryKey: PLATFORM }); },
    onError: (e) => { fail(e); void qc.invalidateQueries({ queryKey: PLATFORM }); },
  });
  const all = q.data?.pending ?? [], wompi = all.filter((p) => p.method === "wompi").length;
  // The oldest first: it is the one closest to the promised time.
  const list = all.filter((p) => p.method !== "wompi").sort((a, b) => Number(b.reference === highlight) - Number(a.reference === highlight) || a.createdAt.localeCompare(b.createdAt));
  const open = (kind: Ask["kind"], p: PendingRow) => { setNote(""); setAsk({ kind, p }); };
  return <div className="grid gap-4">
    {!list.length ? <div className="ed-empty"><Wallet size={30} /><b>No hay pagos por confirmar</b><p>Los pagos por Wompi se confirman solos.</p></div>
      : <ul className="pd-list">{list.map((p) => <Payment key={p.reference} p={p} hot={p.reference === highlight} onAsk={(k) => open(k, p)} />)}</ul>}
    {wompi > 0 && <p className="ed-help">{wompi === 1 ? "Hay 1 pago" : `Hay ${wompi} pagos`} esperando la respuesta de Wompi. Se confirman solos.</p>}
    <ThanksEditor />
    <Dialog open={!!ask} onOpenChange={(o) => { if (!o && !m.isPending) setAsk(null); }}>{ask && <DialogContent className="pr-box adm bg-card">
      <DialogTitle>{ask.kind === "confirm" ? "¿Ya viste el dinero en tu cuenta?" : ask.kind === "resend" ? "Pedir otra captura" : "Rechazar el pago"}</DialogTitle>
      <DialogDescription>{ask.kind === "confirm" ? `Deben ser ${fmt(ask.p.amount)} de ${ask.p.restaurant} por ${methodName(ask.p.method)}. Una captura se puede falsificar: revisa siempre tu cuenta.` : ask.kind === "resend" ? `${ask.p.restaurant} no tiene que volver a pagar, solo adjuntar otra captura.` : `${ask.p.restaurant} volverá a los medios de pago y no se activará nada.`}</DialogDescription>
      {ask.kind !== "confirm" && <><div className="pd-why">{WHY[ask.kind].map((x) => <button key={x} type="button" className={note === x ? "on" : ""} onClick={() => setNote(x)}>{x}</button>)}</div>
        <label className="su-f"><span>Motivo que verá el restaurante</span><textarea className="adm-field" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label></>}
      <div className="flex flex-wrap gap-2"><button type="button" className="btn-fire sm" disabled={m.isPending || (ask.kind !== "confirm" && note.trim().length < 4)} onClick={() => m.mutate(ask)}>{m.isPending ? "Un momento…" : ask.kind === "confirm" ? "Sí, confirmar y activar" : ask.kind === "resend" ? "Pedir otra captura" : "Rechazar"}</button><button type="button" className="btn-ghost sm" disabled={m.isPending} onClick={() => setAsk(null)}>Volver</button></div>
    </DialogContent>}</Dialog>
    <Dialog open={!!sent} onOpenChange={(o) => { if (!o) setSent(null); }}>{sent && <DialogContent className="pr-box adm bg-card">
      <DialogTitle>{sent.kind === "confirm" ? "Dale las gracias" : "Avísale"} a {sent.s.restaurant}</DialogTitle>
      <DialogDescription>{sent.s.mail === "sent" ? `Ya le enviamos este mensaje a ${sent.s.email}.` : sent.s.mail === "failed" ? "El correo no se pudo enviar. Envíale el mensaje por WhatsApp." : sent.s.email ? "El correo automático todavía no está configurado. Envíale el mensaje por WhatsApp." : "Este restaurante no tiene correo. Envíale el mensaje por WhatsApp."}</DialogDescription>
      <p className="pd-msg">{sent.s.text}</p>
      <div className="flex flex-wrap gap-2">{sent.s.wa ? <a className="btn-wa sm" target="_blank" rel="noopener noreferrer" href={sent.s.wa}><MessageCircle size={17} /> Enviar por WhatsApp</a> : <button type="button" className="btn-ghost sm" onClick={() => { navigator.clipboard.writeText(sent.s.text).then(() => toast.success("Mensaje copiado")).catch(() => toast.error("No se pudo copiar")); }}><Copy size={16} /> Copiar (no hay WhatsApp guardado)</button>}<button type="button" className="btn-ghost sm" onClick={() => setSent(null)}>Cerrar</button></div>
    </DialogContent>}</Dialog>
  </div>;
}

function Wait({ from }: { from: string }) {
  const due = dueAt(from), left = Math.round((Date.parse(due) - Date.now()) / 3_600_000), tone = left < 0 ? "alert" : left < 12 ? "edit" : "info";
  return <span className={`su-tag ${tone}`}><Clock size={14} /> {left < 0 ? "Pasó el plazo de 48 horas hábiles" : left < 12 ? `Vence pronto · ${when(due)}` : `Confirmar antes del ${when(due)}`}</span>;
}
function Payment({ p, hot, onAsk }: { p: PendingRow; hot: boolean; onAsk: (k: Ask["kind"]) => void }) {
  return <li className={`pd ${hot ? "hot" : ""}`}>
    {p.proofAt ? <ProofImage reference={p.reference} stamp={p.proofAt} restaurant={p.restaurant} /> : <div className="pd-shot none">{p.via === "whatsapp" ? <><MessageCircle size={28} /><b>La envía por WhatsApp</b><small>Búscala en tu chat con esta referencia.</small></> : <><ImageOff size={28} /><b>Sin captura</b><small>Pídesela antes de confirmar.</small></>}</div>}
    <div className="pd-body">
      <header><div><h3>{p.restaurant}</h3><p>Avisó {ago(Date.parse(p.createdAt))} · {when(p.createdAt)}</p></div><strong>{fmt(p.amount)}</strong></header>
      <div className="pd-tags"><Wait from={p.createdAt} />{p.review === "resend" && <span className="su-tag edit">Esperando otra captura: {p.note}</span>}</div>
      <ul className="pr-items">{(p.items.length ? p.items : [p.concept]).map((x) => <li key={x}><Check size={15} strokeWidth={3} />{x}</li>)}</ul>
      <dl className="pr-dl"><div><dt>Concepto</dt><dd>{p.concept}</dd></div><div><dt>Medio</dt><dd>{methodName(p.method)}</dd></div><div><dt>Referencia</dt><dd>{p.reference}</dd></div><div><dt>Contacto</dt><dd>{p.name || "Sin nombre"}{p.email && <a href={`mailto:${p.email}`}><Mail size={14} /> {p.email}</a>}{p.phone && <a target="_blank" rel="noopener noreferrer" href={`https://wa.me/${p.phone}`}><MessageCircle size={14} /> +{p.phone}</a>}</dd></div></dl>
      <div className="pd-acts"><button type="button" className="btn-fire sm" onClick={() => onAsk("confirm")}><Check size={17} /> Confirmar</button><button type="button" className="btn-ghost sm" onClick={() => onAsk("resend")}><Send size={16} /> Pedir otra captura</button><button type="button" className="btn-ghost sm pd-no" onClick={() => onAsk("reject")}><X size={16} /> Rechazar</button></div>
    </div>
  </li>;
}
/** Bank data: asked one by one and only while looking at it. */
export function ProofImage({ reference, stamp, restaurant }: { reference: string; stamp: string; restaurant: string }) {
  const call = useServerFn(paymentDesk), [big, setBig] = useState(false);
  const q = useQuery({ queryKey: ["proof", reference, stamp], queryFn: () => call({ data: { action: "proof", reference } }), staleTime: Infinity, gcTime: 60_000 });
  if (!q.data?.image) return <div className="pd-shot none">{q.isPending ? "Cargando…" : q.isError ? "No se pudo cargar la captura" : "Captura borrada (12 meses)"}</div>;
  return <><button type="button" className="pd-shot" onClick={() => setBig(true)} aria-label={`Ampliar la captura de ${restaurant}`}><img src={q.data.image} alt={`Comprobante de ${restaurant}`} /><span>Ampliar</span></button>
    <Dialog open={big} onOpenChange={setBig}><DialogContent className="pr-box pd-big adm bg-card"><DialogTitle>Comprobante de {restaurant}</DialogTitle><DialogDescription>{reference}</DialogDescription><img src={q.data.image} alt={`Comprobante de ${restaurant}`} /></DialogContent></Dialog></>;
}

/** In the history the picture is only asked for when somebody wants to see it. */
export function ProofLink(p: { reference: string; stamp: string; restaurant: string }) {
  const [on, setOn] = useState(false);
  return on ? <div className="mt-2 max-w-52"><ProofImage {...p} /></div> : <button type="button" className="text-sm underline" onClick={() => setOn(true)}>Ver captura</button>;
}

const KEY = ["thanks"] as const;
function ThanksEditor() {
  const call = useServerFn(paymentDesk), qc = useQueryClient(), [open, setOpen] = useState(false), [draft, setDraft] = useState<Thanks | null>(null);
  const q = useQuery({ queryKey: KEY, queryFn: () => call({ data: { action: "thanks" } }), enabled: open });
  const save = useMutation({ mutationFn: (thanks: Thanks) => call({ data: { action: "saveThanks", thanks } }), onSuccess: (r) => { qc.setQueryData(KEY, r); setDraft(null); toast.success("Mensaje guardado"); }, onError: fail });
  if (!open) return <button type="button" className="btn-ghost sm w-fit" onClick={() => setOpen(true)}><Mail size={16} /> Editar el mensaje de agradecimiento</button>;
  const t = draft ?? q.data?.thanks ?? null, set = (x: Partial<Thanks>) => { if (t) setDraft({ ...t, ...x }); };
  if (!t) return <p className="su-none">{q.isError ? "No se pudo cargar. Revisa tu conexión." : "Cargando…"}</p>;
  const sample = thanksText({ ...t, tips: t.tips.filter((x) => x.trim()).length ? t.tips.filter((x) => x.trim()) : DEFAULT_THANKS.tips }, { name: "Ana", restaurant: "Restaurante de ejemplo", plan: "Plan Pro Autogestionable Full", turn: 0, product: { name: MODULE_NAME.mesero, desc: MODULE_INFO.find((x) => x.key === "mesero")?.desc ?? "", price: DEFAULT_PRICING.modules.mesero.price } });
  return <Card title="Mensaje de agradecimiento" note="Se envía por correo al confirmar un pago y es el mismo que abre WhatsApp." end={<button type="button" className="icon-btn" aria-label="Cerrar" onClick={() => { setOpen(false); setDraft(null); }}><X size={18} /></button>}>
    <div className="pd-edit"><div className="grid gap-3">
      <label className="su-f"><span>Asunto del correo</span><input className="adm-field" maxLength={120} value={t.subject} onChange={(e) => set({ subject: e.target.value })} /></label>
      <label className="su-f"><span>Mensaje</span><textarea className="adm-field" rows={11} maxLength={2000} value={t.body} onChange={(e) => set({ body: e.target.value })} /></label>
      <p className="ed-help">Se completan solos: {"{nombre}, {restaurante}, {plan}, {consejo} y {producto}"}.</p>
      <label className="su-f"><span>Consejos, uno por línea (se van turnando)</span><textarea className="adm-field" rows={7} value={t.tips.join("\n")} onChange={(e) => set({ tips: e.target.value.split("\n").slice(0, 20).map((x) => x.slice(0, 300)) })} /></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={t.offer} onChange={(e) => set({ offer: e.target.checked })} /> Sugerir un módulo que el restaurante aún no tiene</label>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn-fire sm" disabled={!draft || save.isPending} onClick={() => save.mutate(t)}>{save.isPending ? "Guardando…" : "Guardar mensaje"}</button><button type="button" className="btn-ghost sm" onClick={() => setDraft(DEFAULT_THANKS)}>Volver al mensaje original</button></div>
    </div><div><b>Así se verá</b><p className="pd-msg"><b>{sample.subject}</b>{"\n\n"}{sample.text}</p></div></div>
  </Card>;
}
