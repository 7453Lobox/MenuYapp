import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bike, CheckCircle2, ChefHat, PackageCheck, ReceiptText, X, type LucideIcon } from "lucide-react";
import { PayBox } from "@/components/site/PayBox";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { useLang } from "@/i18n/site";
import { orderProgress, type OrderProgress } from "@/lib/dashboard.functions";
import { useLive } from "@/lib/live";
import { lsKey } from "@/lib/tenant";
import { parseSent, SENT_EVENT, SENT_KEY, type SentOrder } from "@/lib/wa-handoff";

/** 0 received, 1 being prepared, 2 ready or on its way. */
export const stepOf = (p: OrderProgress) => (p.delivered || p.onWay || p.kitchen === "done" ? 2 : p.kitchen !== "none" || p.status === "confirmed" ? 1 : 0);

/** After an order: what is left to do in WhatsApp, and the state of the order live until it is served. */
export function OrderSent() {
  const { t } = useLang();
  const [sent, setSent] = useState<SentOrder | null>(null);
  const [open, setOpen] = useState(true);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const read = () => { try { setSent(parseSent(sessionStorage.getItem(lsKey(SENT_KEY)))); setOpen(true); } catch { /* ignore */ } };
    read();
    window.addEventListener(SENT_EVENT, read);
    return () => window.removeEventListener(SENT_EVENT, read);
  }, []);
  const token = sent?.token, qc = useQueryClient();
  const { data, refetch } = useQuery({ queryKey: ["order-progress", token], queryFn: () => orderProgress({ data: { token: token! } }), enabled: !!token });
  useLive((e) => { if (e.type === "status" || e.type === "sync") { void refetch(); void qc.invalidateQueries({ queryKey: ["order-pay"] }); } }, { on: !!token, order: token ?? null });
  const forget = () => { try { sessionStorage.removeItem(lsKey(SENT_KEY)); } catch { /* ignore */ } setSent(null); };
  useEffect(() => {
    if (!sent || !open) return;
    ok.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [sent, open]);
  if (!sent) return null;
  const step = data ? stepOf(data) : 0, off = data?.status === "cancelled";
  const steps: [LucideIcon, string][] = [[ReceiptText, t("st0")], [ChefHat, t("st1")], data?.delivery === "domicilio" ? [Bike, t("st2d")] : [PackageCheck, t("st2")]];
  if (!open) return (
    <div className="track-pill" role="status">
      <button type="button" onClick={() => setOpen(true)}>#{sent.code} · <b>{off ? "✕" : steps[step]![1]}</b></button>
      <button type="button" onClick={forget} aria-label={t("close")}><X size={15} /></button>
    </div>
  );
  return (
    <div className="overlay ck-center" onClick={() => setOpen(false)}>
      <div className="ck-dialog os-card" role="dialog" aria-modal="true" aria-labelledby="os-title" onClick={(e) => e.stopPropagation()}>
        <CheckCircle2 size={46} className="os-check" aria-hidden />
        <h2 id="os-title">{t("sentTitle", { x: sent.code })}</h2>
        {off ? <p role="alert">{t("stX")}</p> : <>
          {step === 0 && <p>{t("sentText")}</p>}
          {data && <ol className="track" aria-label={t("follow")}>{steps.map(([I, label], i) => <li key={label} className={i <= step ? "on" : ""} aria-current={i === step ? "step" : undefined}><I size={20} aria-hidden /><span>{label}</span></li>)}</ol>}
        </>}
        {token && !off && <PayBox token={token} code={sent.code} wa={sent.url} />}
        <a className="btn-wa" href={sent.url} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> {t("openWa")}</a>
        <button ref={ok} type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t("sentDone")}</button>
      </div>
    </div>
  );
}
