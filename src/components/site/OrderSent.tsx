import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bike, CheckCircle2, ChefHat, ChevronUp, CircleX, PackageCheck, PartyPopper, ReceiptText, X, type LucideIcon } from "lucide-react";
import { PayBox } from "@/components/site/PayBox";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { useLang } from "@/i18n/site";
import { useBrand } from "@/lib/brand-context";
import { orderProgress, type OrderProgress } from "@/lib/dashboard.functions";
import { useLive } from "@/lib/live";
import { playStepSound } from "@/lib/sfx";
import { lsKey } from "@/lib/tenant";
import { addSent, parseSent, SENT_EVENT, SENT_KEY, TOKEN, TRACK_PARAM, type SentOrder } from "@/lib/wa-handoff";

export type Step = "got" | "cook" | "ready" | "way" | "done";
/** Only deliveries go out to the street. */
export const stepsOf = (delivery: OrderProgress["delivery"] | undefined): Step[] => (delivery === "domicilio" ? ["got", "cook", "ready", "way", "done"] : ["got", "cook", "ready", "done"]);
/** A rider may be chosen before the food is ready: until the kitchen finishes, it is still being prepared. */
export const stepOf = (p: OrderProgress): Step => (p.delivered ? "done" : p.kitchen === "pending" || p.kitchen === "preparing" ? "cook" : p.onWay && p.delivery === "domicilio" ? "way" : p.kitchen === "done" ? "ready" : p.status === "confirmed" ? "cook" : "got");
/** The notice stays until the order ends. A restaurant that doesn't mark its deliveries would never end it, so there it closes once accepted. */
export const canClose = (p: OrderProgress | null | undefined) => !!p && (p.delivered || p.status === "cancelled" || (!p.tracked && p.status === "confirmed"));

const ICON: Record<Step, LucideIcon> = { got: ReceiptText, cook: ChefHat, ready: PackageCheck, way: Bike, done: PartyPopper };
const LABEL = { got: "st0", cook: "st1", ready: "st2", way: "st2d", done: "st3" } as const;
const load = () => { try { return parseSent(localStorage.getItem(lsKey(SENT_KEY))); } catch { return []; } };
const save = (list: SentOrder[]) => { try { if (list.length) localStorage.setItem(lsKey(SENT_KEY), JSON.stringify(list)); else localStorage.removeItem(lsKey(SENT_KEY)); } catch { /* storage blocked */ } };

/** «Mi pedido»: every order this phone has on its way, live, on any page of the restaurant until it is delivered. */
export function OrderSent() {
  const { info } = useBrand(), [list, setList] = useState<SentOrder[]>([]), [open, setOpen] = useState<string | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Opened from the link of the WhatsApp message, maybe on another phone.
    const token = new URLSearchParams(window.location.search).get(TRACK_PARAM), saved = load();
    let alive = true;
    setList(saved);
    if (token && TOKEN.test(token)) {
      const mine = saved.find((o) => o.token === token);
      if (mine) setOpen(mine.code);
      else orderProgress({ data: { token } }).then((p) => { if (!alive || !p) return; const l = addSent(load(), { code: p.code, url: info.wa(`Hola, escribo por el pedido #${p.code}.`), at: Date.now(), token }); save(l); setList(l); setOpen(p.code); }).catch(() => undefined);
    }
    const fresh = () => { const l = load(); setList(l); setOpen(l[0]?.code ?? null); };
    window.addEventListener(SENT_EVENT, fresh);
    return () => { alive = false; window.removeEventListener(SENT_EVENT, fresh); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The cart button and the cookie notice sit above the bar.
  useEffect(() => {
    const el = box.current, root = document.documentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => root.style.setProperty("--trk-h", `${el.offsetHeight + 10}px`));
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--trk-h"); };
  }, [list.length]);
  if (!list.length) return null;
  const forget = (code: string) => { const l = load().filter((o) => o.code !== code); save(l); setList(l); setOpen(null); };
  return <div className="trk" ref={box}>{list.map((o) => <Track key={o.code} sent={o} open={open === o.code} onOpen={(v) => setOpen(v ? o.code : null)} onForget={() => forget(o.code)} />)}</div>;
}

function Track({ sent, open, onOpen, onForget }: { sent: SentOrder; open: boolean; onOpen: (v: boolean) => void; onForget: () => void }) {
  const { t } = useLang(), qc = useQueryClient(), token = sent.token, ok = useRef<HTMLButtonElement>(null);
  const { data, refetch } = useQuery({ queryKey: ["order-progress", token], queryFn: () => orderProgress({ data: { token: token! } }), enabled: !!token, refetchInterval: (q) => (canClose(q.state.data) ? false : 60_000), refetchOnWindowFocus: true });
  useLive((e) => { if (e.type === "status" || e.type === "sync") { void refetch(); void qc.invalidateQueries({ queryKey: ["order-pay"] }); } }, { on: !!token, order: token ?? null });
  const off = data?.status === "cancelled", step = data ? stepOf(data) : "got", steps = stepsOf(data?.delivery), at = steps.indexOf(step), key = off ? "off" : step;
  // Without a token, or when the order no longer exists, there is nothing to wait for.
  const closable = !token || data === null || canClose(data);
  const last = useRef<string | null>(null);
  useEffect(() => { if (!data) return; if (last.current && last.current !== key) { playStepSound(); navigator.vibrate?.(180); } last.current = key; }, [data, key]);
  useEffect(() => {
    if (!open) return;
    ok.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const I = off ? CircleX : ICON[step], label = off ? t("stOff") : t(LABEL[step]);
  return <>
    <div className={`trk-bar ${off ? "off" : step === "done" ? "end" : ""}`}>
      <button type="button" className="trk-main" onClick={() => onOpen(true)} aria-label={`${t("stMine")} #${sent.code}: ${label}. ${t("stSee")}`}>
        <span className="trk-ic"><I size={22} aria-hidden /></span>
        <span className="trk-tx"><small>{t("stMine")} #{sent.code}</small><b role="status">{label}</b>{!off && <span className="trk-seg" aria-hidden>{steps.map((s, i) => <i key={s} className={i < at || step === "done" ? "on" : i === at ? "on now" : ""} />)}</span>}</span>
        <span className="trk-see">{t("stSee")} <ChevronUp size={16} aria-hidden /></span>
      </button>
      {closable && <button type="button" className="trk-x" onClick={onForget} aria-label={t("close")}><X size={19} /></button>}
    </div>
    {open && <div className="overlay ck-center" onClick={() => onOpen(false)}>
      <div className="ck-dialog os-card" role="dialog" aria-modal="true" aria-labelledby="os-title" onClick={(e) => e.stopPropagation()}>
        {off ? <CircleX size={46} className="os-bad" aria-hidden /> : step === "done" ? <PartyPopper size={46} className="os-check" aria-hidden /> : <CheckCircle2 size={46} className="os-check" aria-hidden />}
        <h2 id="os-title">{step === "got" && !off ? t("sentTitle", { x: sent.code }) : `${t("stMine")} #${sent.code}`}</h2>
        {off ? <p role="alert">{t("stX")}</p> : <>
          {step === "got" && <p>{t("sentText")}</p>}{step === "done" && <p>{t("stBye")}</p>}
          {data && <ol className="track" style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }} aria-label={t("follow")}>{steps.map((s, i) => { const S = ICON[s]; return <li key={s} className={i <= at ? "on" : ""} aria-current={i === at ? "step" : undefined}><S size={20} aria-hidden /><span>{t(LABEL[s])}</span></li>; })}</ol>}
        </>}
        {token && !off && step !== "done" && <PayBox token={token} code={sent.code} wa={sent.url} />}
        <a className="btn-wa" href={sent.url} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> {t("openWa")}</a>
        <button ref={ok} type="button" className="btn-ghost" onClick={() => (closable && (off || step === "done") ? onForget() : onOpen(false))}>{step === "got" && !off ? t("sentDone") : t("close")}</button>
        {!closable && <small className="os-keep">{t("stKeep")}</small>}
      </div>
    </div>}
  </>;
}
