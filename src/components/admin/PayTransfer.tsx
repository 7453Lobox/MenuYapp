import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Camera, Check, Clock, FileCheck2, ImageUp, MessageCircle, Pencil, Rocket, ScanSearch, TriangleAlert } from "lucide-react";
import { BrebPay } from "@/components/admin/BrebPay";
import { readPhoto } from "@/components/admin/readImage";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Payment } from "@/lib/billing.types";
import { cop } from "@/lib/money";
import { isPhone, methodName, noticeText, proofError, REVIEW_HOURS, type Proof } from "@/lib/payment-notice";
import { myPayment } from "@/lib/payment-review.functions";
import { ACCOUNT_KEYS, ACCOUNT_LABEL, accountText, providerWa, type AccountKey, type Provider } from "@/lib/provider";
import { useTenant } from "@/lib/site-context";

const when = (v: string) => new Date(v).toLocaleString("es-CO", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });
const phone = () => typeof navigator !== "undefined" && isPhone(navigator.userAgent);
const said = (e: unknown, other: string) => void toast.error(e instanceof Error ? e.message : other);
export const waitingOf = (list: Payment[]) => list.find((p) => p.status === "pending" && p.method !== "wompi");

function Box({ open, title, text, onClose, children }: { open: boolean; title: string; text?: string; onClose: () => void; children: ReactNode }) {
  return <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="pr-box adm bg-card"><DialogTitle>{title}</DialogTitle><DialogDescription className={text ? "" : "sr-only"}>{text ?? title}</DialogDescription>{children}</DialogContent></Dialog>;
}
function Shot({ image, onImage }: { image: string; onImage: (v: string) => void }) {
  const [busy, setBusy] = useState(false);
  const read = async (f: File | undefined) => { if (!f) return; setBusy(true); try { onImage(await readPhoto(f, 1600)); } catch (e) { said(e, "No se pudo leer la imagen"); } finally { setBusy(false); } };
  return <label className={`pr-drop ${image ? "has" : ""}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void read(e.dataTransfer.files[0]); }}>
    {image ? <img src={image} alt="Captura que vas a enviar" /> : <ImageUp size={34} aria-hidden />}
    <span className="btn-ghost sm">{busy ? "Leyendo…" : image ? "Cambiar la captura" : "Elegir la captura"}</span>
    <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void read(f); }} />
  </label>;
}

/** «¿Cómo quieres pagar?»: the methods as buttons, the data of the chosen one and «Ya pagué». */
export function PayTransfer({ provider, amount, busy, onSend }: { provider: Provider; amount: number; busy: boolean; onSend: (method: AccountKey, proof: Proof) => void }) {
  const [m, setM] = useState<AccountKey | null>(null), [open, setOpen] = useState(false), [image, setImage] = useState(""), [byWa, setByWa] = useState(false);
  const list = ACCOUNT_KEYS.filter((k) => provider.accounts[k].on), onPhone = phone(), a = m ? provider.accounts[m] : null;
  const proof: Proof = { ...(image ? { image } : {}), whatsapp: byWa && !image }, missing = proofError(proof, onPhone);
  if (!list.length) return null;
  return <div className="pr-pay">
    <div className="pr-methods" role="group" aria-label="Medios de pago">{list.map((k) => <button key={k} type="button" className={m === k ? "on" : ""} aria-pressed={m === k} onClick={() => setM(k)}>{m === k && <Check size={17} strokeWidth={3} />}{ACCOUNT_LABEL[k]}</button>)}</div>
    {m && a && <div className="pr-data">
      {m === "breb" && a.number ? <BrebPay a={a} /> : a.number ? <p className="pr-acc"><small>{ACCOUNT_LABEL[m]}</small><b>{accountText(a)}</b></p>
        : <p>Todavía no publicamos esta cuenta. <a className="underline" target="_blank" rel="noopener noreferrer" href={providerWa(provider, `Hola, quiero pagar ${cop(amount)} por ${ACCOUNT_LABEL[m]}. ¿Me das los datos?`)}>Pídenos los datos por WhatsApp</a>.</p>}
      <p>Valor exacto: <b>{cop(amount)}</b></p>
      <p className="pr-tip"><Camera size={20} /><span><b>Toma una captura de pantalla cuando termines de pagar.</b> La necesitas en el siguiente paso.</span></p>
      <button type="button" className="btn-fire justify-center" disabled={busy} onClick={() => setOpen(true)}>Ya pagué</button>
    </div>}
    <Box open={open && !!m} title="Envía tu comprobante" text={m ? `Pago de ${cop(amount)} por ${ACCOUNT_LABEL[m]}. Que se vean el valor, la fecha y el número de la transacción.` : ""} onClose={() => { if (!busy) setOpen(false); }}>
      <Shot image={image} onImage={setImage} />
      {!onPhone && !image && <label className="pr-check"><input type="checkbox" checked={byWa} onChange={(e) => setByWa(e.target.checked)} /><span><b>La envío por WhatsApp</b><small>Si la captura está en tu teléfono, marca esta opción y envíanosla desde allí.</small></span></label>}
      <p className="ed-help">Solo la ven tu restaurante y nuestro equipo de pagos. Se borra a los 12 meses.</p>
      {missing && <p className="pr-miss">{missing}</p>}
      <button type="button" className="btn-fire justify-center" disabled={busy || !!missing} onClick={() => { if (m) onSend(m, proof); }}>{busy ? "Enviando…" : "Enviar"}</button>
    </Box>
  </div>;
}

/** What the restaurant sees from «Enviar» until the payment is confirmed, in every tab and after coming back. */
export function PaymentReview({ p, provider }: { p: Payment; provider: Provider }) {
  const t = useTenant(), qc = useQueryClient(), call = useServerFn(myPayment);
  const [view, setView] = useState<"" | "status" | "fix" | "cancel">(""), [image, setImage] = useState("");
  const box = useRef<HTMLElement>(null);
  // It replaces a long form: whoever just pressed «Enviar» must see it.
  useEffect(() => { const r = box.current?.getBoundingClientRect(); if (r && (r.top < 0 || r.top > innerHeight * .6)) box.current?.scrollIntoView({ block: "start" }); }, []);
  const file = p.proof_via === "file", again = p.review === "resend", needs = again || !file;
  const shot = useQuery({ queryKey: ["billing", "proof", p.reference, p.proof_at], queryFn: () => call({ data: { action: "image", reference: p.reference } }), enabled: view === "status" && !!p.proof_at, staleTime: 300_000 });
  const m = useMutation({
    mutationFn: (d: { action: "attach"; image: string } | { action: "cancel" }) => call({ data: { ...d, reference: p.reference } }),
    onSuccess: async (_, d) => { setView(""); setImage(""); await qc.invalidateQueries({ queryKey: ["billing"] }); toast.success(d.action === "cancel" ? "Aviso cancelado. Ya puedes elegir otra vez cómo pagar." : "Recibimos tu captura"); },
    onError: (e) => { said(e, "No se pudo guardar"); void qc.invalidateQueries({ queryKey: ["billing"] }); },
  });
  const items = p.items?.length ? p.items : [p.concept];
  const wa = providerWa(provider, noticeText({ restaurant: t.name, concept: p.concept, amount: p.amount, method: p.method, reference: p.reference, attached: file && !again }));
  const steps: [string, ReactNode][] = [["Comprobante enviado", <FileCheck2 key="a" size={20} />], ["En revisión", <ScanSearch key="b" size={20} />], ["Plan activo", <Rocket key="c" size={20} />]], at = needs ? 0 : 1;
  return <section ref={box} className="pr" aria-label="Pago en revisión">
    <header><span className="pr-ok"><Check size={26} strokeWidth={3} /></span><div><h2>¡Gracias por elegir {provider.name}!</h2>
      <p>{again ? "Revisamos tu pago y necesitamos otra captura." : file ? `Recibimos tu comprobante. Confirmaremos tu pago en un máximo de ${REVIEW_HOURS} horas hábiles; puede ser antes.` : `Registramos tu pago. Cuando nos llegue la captura, lo confirmaremos en un máximo de ${REVIEW_HOURS} horas hábiles; puede ser antes.`}</p></div></header>
    {again ? <p className="pr-warn"><TriangleAlert size={20} /><span><b>Falta una captura nueva.</b> {p.review_note}</span></p> : !file && <p className="pr-warn"><MessageCircle size={20} /><span>{p.proof_via === "whatsapp" ? <b>Envíanos la captura por WhatsApp para empezar la revisión.</b> : <b>Falta la captura de tu comprobante.</b>} También puedes adjuntarla aquí.</span></p>}
    <ul className="pr-items">{items.map((x) => <li key={x}><Check size={16} strokeWidth={3} />{x}</li>)}</ul>
    <ol className="pr-steps">{steps.map(([label, icon], i) => <li key={label} className={i < at ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}><i>{i < at ? <Check size={20} strokeWidth={3} /> : icon}</i><span>{i === 0 && needs ? "Falta la captura" : label}</span></li>)}</ol>
    <div className="pr-acts">
      {needs && <button type="button" className="btn-fire" onClick={() => setView("fix")}><ImageUp size={18} /> Adjuntar captura</button>}
      <a className="btn-wa" target="_blank" rel="noopener noreferrer" href={wa}><MessageCircle size={18} /> Notificar por WhatsApp</a>
      <button type="button" className="btn-ghost" onClick={() => setView("status")}><Clock size={18} /> Ver estado</button>
      <button type="button" className="btn-ghost" onClick={() => setView("fix")}><Pencil size={18} /> Corregir o reintentar</button>
    </div>
    <Box open={view === "status"} title="Estado de tu pago" onClose={() => setView("")}>
      <dl className="pr-dl"><div><dt>Estado</dt><dd>{again ? "Necesitamos otra captura" : file ? "En revisión" : "Esperando la captura"}</dd></div><div><dt>Fecha</dt><dd>{when(p.created_at)}</dd></div><div><dt>Concepto</dt><dd>{p.concept}</dd></div><div><dt>Monto</dt><dd>{cop(p.amount)} COP</dd></div><div><dt>Medio</dt><dd>{methodName(p.method)}</dd></div><div><dt>Referencia</dt><dd>{p.reference}</dd></div></dl>
      {p.proof_at ? shot.data?.image ? <img className="pr-shot" src={shot.data.image} alt="Captura que enviaste" /> : <p className="ed-help">{shot.isError ? "No se pudo cargar la captura." : "Cargando la captura…"}</p> : <p className="ed-help">Aún no hay una captura en la plataforma.</p>}
    </Box>
    <Box open={view === "fix"} title="Corregir o reintentar" onClose={() => { if (!m.isPending) { setView(""); setImage(""); } }}>
      <div className="pr-opt"><b>{p.proof_at ? "Cambiar la captura" : "Adjuntar la captura"}</b><p className="ed-help">Úsalo si ya pagaste. No tienes que volver a pagar.</p><Shot image={image} onImage={setImage} />
        <button type="button" className="btn-fire justify-center" disabled={!image || m.isPending} onClick={() => m.mutate({ action: "attach", image })}>{m.isPending ? "Enviando…" : "Enviar esta captura"}</button></div>
      <div className="pr-opt"><b>Volver a los medios de pago</b><p className="ed-help">Cancela este aviso para elegir otro plan u otro medio. Si ya enviaste el dinero, no lo canceles: escríbenos.</p>
        <button type="button" className="btn-ghost sm w-fit" disabled={m.isPending} onClick={() => setView("cancel")}>Cancelar este aviso</button></div>
    </Box>
    <Box open={view === "cancel"} title="¿Cancelar este aviso de pago?" text={`Dejaremos de revisar el pago de ${cop(p.amount)}. Hazlo solo si no enviaste el dinero.`} onClose={() => { if (!m.isPending) setView(""); }}>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn-fire sm" disabled={m.isPending} onClick={() => m.mutate({ action: "cancel" })}>{m.isPending ? "Un momento…" : "Sí, cancelar"}</button><button type="button" className="btn-ghost sm" disabled={m.isPending} onClick={() => setView("")}>No, dejarlo</button></div>
    </Box>
  </section>;
}

/** The answer to the last payment, when it was not accepted. */
export function PaymentRejected({ list, provider }: { list: Payment[]; provider: Provider }) {
  const p = list.find((x) => x.method !== "wompi" && x.review !== "cancelled");
  if (!p || p.status !== "failed" || p.review !== "rejected") return null;
  return <p className="pr-warn bad"><TriangleAlert size={20} /><span><b>No pudimos confirmar tu pago de {cop(p.amount)}.</b> {p.review_note} Puedes intentarlo de nuevo o <a className="underline" target="_blank" rel="noopener noreferrer" href={providerWa(provider, `Hola. No confirmaron mi pago con referencia ${p.reference} y quiero revisarlo.`)}>escribirnos por WhatsApp</a>.</span></p>;
}
/** Says it the moment the payment is confirmed, without reloading. */
export function usePaidNews(list: Payment[] | undefined) {
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (!list) return;
    const now = waitingOf(list)?.reference ?? null, before = was.current;
    const last = before && before !== now ? list.find((p) => p.reference === before) : undefined;
    if (last?.status === "paid") toast.success("¡Pago confirmado! Ya está activo.", { duration: 12_000 });
    if (last?.review === "rejected") toast.error("No pudimos confirmar tu pago. Mira el motivo en Suscripción.", { duration: 12_000 });
    was.current = now;
  }, [list]);
}
