import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban, Copy, MessageCircle, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cop, editMoney, parseMoney } from "@/lib/money";
import { methodName } from "@/lib/payment-notice";
import { canRefund, canVoid, netOf, REFUND_VIA, WHY, type Reverse } from "@/lib/payment-reverse";
import { paymentDesk } from "@/lib/payment-review.functions";
import { ProofLink } from "./Pending";
import { fail, Loading, num, PLATFORM, Stats, useAsk, when, type Of } from "./shared";

type Pay = Of<"payments">["payments"][number];
type Ask = { p: Pay; kind: "void" | "refund" };
type Sent = NonNullable<Awaited<ReturnType<typeof paymentDesk>>["sent"]>;
const STATE: Record<string, [string, string]> = { paid: ["Pagado", "add"], part: ["Devuelto en parte", "edit"], pending: ["Por confirmar", "edit"], failed: ["Rechazado", "alert"], cancelled: ["Cancelado", "info"], voided: ["Anulado", "del"], refunded: ["Devuelto", "del"] };
const stateOf = (p: Pay) => (p.review === "cancelled" ? "cancelled" : p.status === "paid" && p.refunded > 0 ? "part" : p.status);

/** «Historial de pagos»: every payment of the platform, and undoing one. */
export function Payments() {
  const q = useAsk("payments", { action: "payments" }), [text, setText] = useState(""), [state, setState] = useState(""), [ask, setAsk] = useState<Ask | null>(null), [sent, setSent] = useState<Sent | null>(null);
  if (!q.data) return <Loading error={q.isError} />;
  const n = text.trim().toLowerCase(), all = q.data.payments, list = all.filter((p) => (!state || stateOf(p) === state) && (!n || `${p.restaurant} ${p.concept} ${p.reference} ${p.no}`.toLowerCase().includes(n)));
  const paid = all.filter((p) => p.status === "paid" && p.method !== "promocion"), month = new Date().toISOString().slice(0, 7), back = all.reduce((s, p) => s + p.refunded, 0), sum = (l: Pay[]) => l.reduce((s, p) => s + netOf(p), 0);
  return <><Stats list={[{ n: cop(sum(paid.filter((p) => (p.paid ?? p.created).startsWith(month)))), label: "recibido este mes" }, { n: cop(sum(paid)), label: "recibido en total", note: back ? "Ya sin devoluciones ni pagos anulados" : undefined }, { n: num(paid.length), label: "pagos confirmados" }, { n: cop(back), label: "devuelto a restaurantes" }]} />
    <div className="su-filters"><label className="su-f grow"><span>Buscar</span><input className="adm-field" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Restaurante, concepto o referencia" /></label><label className="su-f"><span>Estado</span><select className="adm-field" value={state} onChange={(e) => setState(e.target.value)}><option value="">Todos</option>{[...new Set(all.map(stateOf))].map((k) => <option key={k} value={k}>{STATE[k]?.[0] ?? k}</option>)}</select></label></div>
    {!list.length ? <p className="su-none">No hay pagos con esos filtros.</p> : <div className="su-scroll"><table className="su-table cards"><thead><tr><th>Fecha</th><th>Restaurante</th><th>Concepto</th><th>Medio</th><th>Valor</th><th>Estado</th><th /></tr></thead><tbody>{list.map((p) => { const st = STATE[stateOf(p)] ?? [p.status, "info"], off = p.status === "voided" || p.status === "refunded"; return <tr key={p.reference}>
      <td data-l="Fecha">{when(p.paid ?? p.created)}</td><td data-l="Restaurante"><b>{p.restaurant}</b>{p.test && <small>Dato de prueba</small>}</td><td data-l="Concepto">{p.concept}<small>{p.reference}</small>{p.proof && <ProofLink reference={p.reference} stamp={p.proof} restaurant={p.restaurant} />}</td><td data-l="Medio">{methodName(p.method)}</td>
      <td data-l="Valor"><span className={off ? "su-off" : ""}>{cop(p.amount)}</span>{p.refunded > 0 && <small>Devuelto {cop(p.refunded)}{p.via && ` por ${methodName(p.via)}`}</small>}</td>
      <td data-l="Estado"><span className={`su-tag ${st[1]}`}>{st[0]}</span>{p.reversed && <small>{p.note}<br />{p.by && `${p.by} · `}{when(p.reversed)}{p.ref && <><br />Ref. {p.ref}</>}</small>}</td>
      <td data-l="" className="su-undo">{!canRefund(p) && <button type="button" className="btn-ghost sm" onClick={() => setAsk({ p, kind: "refund" })}><Undo2 size={15} /> Devolver dinero</button>}{!canVoid(p) && <button type="button" className="btn-ghost sm pd-no" onClick={() => setAsk({ p, kind: "void" })}><Ban size={15} /> Anular pago</button>}</td></tr>; })}</tbody></table></div>}
    {ask && <Undo key={ask.p.reference + ask.kind} ask={ask} close={() => setAsk(null)} onSent={setSent} />}
    <Dialog open={!!sent} onOpenChange={(o) => { if (!o) setSent(null); }}>{sent && <DialogContent className="pr-box adm bg-card"><DialogTitle>Avísale a {sent.restaurant}</DialogTitle>
      <DialogDescription>{sent.mail === "sent" ? `Ya le enviamos este mensaje a ${sent.email}.` : "El mensaje no salió por correo. Envíaselo por WhatsApp."}</DialogDescription><p className="pd-msg">{sent.text}</p>
      <div className="flex flex-wrap gap-2">{sent.wa ? <a className="btn-wa sm" target="_blank" rel="noopener noreferrer" href={sent.wa}><MessageCircle size={17} /> Enviar por WhatsApp</a> : <button type="button" className="btn-ghost sm" onClick={() => { navigator.clipboard.writeText(sent.text).then(() => toast.success("Mensaje copiado")).catch(() => toast.error("No se pudo copiar")); }}><Copy size={16} /> Copiar (no hay WhatsApp guardado)</button>}<button type="button" className="btn-ghost sm" onClick={() => setSent(null)}>Cerrar</button></div></DialogContent>}</Dialog></>;
}

/** Void or refund: the reason, how much, and exactly what the restaurant loses before confirming. */
function Undo({ ask: { p, kind }, close, onSent }: { ask: Ask; close: () => void; onSent: (s: Sent) => void }) {
  const call = useServerFn(paymentDesk), qc = useQueryClient(), left = p.amount - p.refunded, isVoid = kind === "void";
  const [note, setNote] = useState(""), [amount, setAmount] = useState(editMoney(left, "COP")), [via, setVia] = useState<string>((REFUND_VIA as readonly string[]).includes(p.method) ? p.method : "transferencia"), [ref, setRef] = useState(""), [tell, setTell] = useState(!isVoid), [take, setTake] = useState<boolean | null>(null);
  const q = useQuery({ queryKey: ["undo", p.reference], queryFn: () => call({ data: { action: "reversePreview", reference: p.reference } }), staleTime: 0, gcTime: 0 });
  const value = parseMoney(amount || "0", "COP"), whole = value === left, takeBack = take ?? (isVoid || whole), pv = q.data?.preview, bad = !isVoid && (value < 1 || value > left);
  const m = useMutation({
    mutationFn: () => call({ data: { action: "reverse", d: { reference: p.reference, note, was: p.refunded, takeBack, tell, ...(isVoid ? { kind: "void" as const } : { kind: "refund" as const, amount: value, via: via as (typeof REFUND_VIA)[number], ref }) } satisfies Reverse } }),
    onSuccess: (r) => { toast.success(isVoid ? "Pago anulado. Ya no suma en tus cuentas." : `Devolución de ${cop(value)} registrada.`); for (const k of [["control"], PLATFORM]) void qc.invalidateQueries({ queryKey: k }); close(); if (r.sent) onSent(r.sent); },
    onError: (e) => { fail(e); void qc.invalidateQueries({ queryKey: ["control"] }); },
  });
  return <Dialog open onOpenChange={(o) => { if (!o && !m.isPending) close(); }}><DialogContent className="pr-box adm bg-card su-undo-box">
    <DialogTitle>{isVoid ? "Anular pago" : "Devolver dinero"}</DialogTitle>
    <DialogDescription>{isVoid ? `Úsalo si el pago se registró por error y el dinero no entró. Son ${cop(p.amount)} de ${p.restaurant}. Queda en el historial como anulado.` : `Primero haz la devolución desde ${p.method === "wompi" ? "tu panel de Wompi" : "tu banco"}: MenuYApp no mueve dinero, solo la deja registrada. ${p.restaurant} pagó ${cop(p.amount)}${p.refunded ? ` y ya le devolviste ${cop(p.refunded)}` : ""}.`}</DialogDescription>
    {!isVoid && <div className="su-pair2"><label className="su-f"><span>Cuánto devolviste</span><input className="adm-field" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></label><label className="su-f"><span>Por dónde</span><select className="adm-field" value={via} onChange={(e) => setVia(e.target.value)}>{REFUND_VIA.map((k) => <option key={k} value={k}>{methodName(k)}</option>)}</select></label><label className="su-f"><span>Número de la transferencia</span><input className="adm-field" maxLength={80} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Opcional" /></label></div>}
    {bad && <p className="su-fine" role="alert">Escribe un valor entre $1 y {cop(left)}.</p>}
    <div className="pd-why">{WHY[kind].map((x) => <button key={x} type="button" className={note === x ? "on" : ""} aria-pressed={note === x} onClick={() => setNote(x)}>{x}</button>)}</div>
    <label className="su-f"><span>Motivo</span><textarea className="adm-field" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label>
    <label className="su-tick wide"><input type="checkbox" checked={takeBack} onChange={(e) => setTake(e.target.checked)} /> Quitarle también lo que recibió con este pago</label>
    {takeBack && <div className="su-lost">{q.isPending ? "Revisando qué cambia…" : q.isError ? "No se pudo revisar qué cambia. Cierra y vuelve a intentarlo." : <>{pv?.changes.length ? <ul>{pv.changes.map((c) => <li key={c.field}><b>{c.field}</b><span>{c.from}</span><i aria-hidden>→</i><span>{c.to}</span></li>)}</ul> : <p>No cambia nada en su servicio.</p>}{pv?.note && <p>{pv.note}</p>}</>}</div>}
    <label className="su-tick wide"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} /> Avisarle al restaurante</label>
    <div className="flex flex-wrap gap-2"><button type="button" className="btn-fire sm" disabled={m.isPending || bad || note.trim().length < 4 || (takeBack && !q.data)} onClick={() => m.mutate()}>{m.isPending ? "Un momento…" : isVoid ? "Sí, anular el pago" : `Registrar devolución de ${cop(value)}`}</button><button type="button" className="btn-ghost sm" disabled={m.isPending} onClick={close}>Volver</button></div>
  </DialogContent></Dialog>;
}
