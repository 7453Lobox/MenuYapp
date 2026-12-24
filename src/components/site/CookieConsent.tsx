import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Cookie, X } from "lucide-react";
import { useLang } from "@/i18n/site";
import { useTenant } from "@/lib/site-context";
import { CONSENT_CATS, CONSENT_OPEN, readConsent, saveConsent, type ConsentCat } from "@/lib/consent";

const NONE: Record<ConsentCat, boolean> = { prefs: false, client: false };
const ALL: Record<ConsentCat, boolean> = { prefs: true, client: true };

/** Cookie notice of the public site: accept, reject or choose. It opens again from «Configurar cookies» in the footer. */
export function CookieConsent() {
  const { t } = useLang(), { slug } = useTenant();
  const [bar, setBar] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [pick, setPick] = useState(NONE);
  const box = useRef<HTMLElement>(null), first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setBar(!readConsent());
    const open = () => { const c = readConsent(); setPick(c ? { prefs: c.prefs, client: c.client } : NONE); setDialog(true); };
    window.addEventListener(CONSENT_OPEN, open);
    return () => window.removeEventListener(CONSENT_OPEN, open);
  }, []);
  // The floating cart button sits above the notice instead of under it.
  useEffect(() => {
    const root = document.documentElement, el = box.current;
    if (!bar || !el) return;
    const o = new ResizeObserver(() => root.style.setProperty("--ck-h", `${el.offsetHeight + 12}px`));
    o.observe(el);
    return () => { o.disconnect(); root.style.removeProperty("--ck-h"); };
  }, [bar]);
  useEffect(() => {
    if (!dialog) return;
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setDialog(false); };
    window.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = overflow; before?.focus?.(); };
  }, [dialog]);
  const decide = (c: Record<ConsentCat, boolean>) => { saveConsent(c); setBar(false); setDialog(false); };
  return (
    <>
      {bar && (
        <section ref={box} className="ck-bar" aria-label="Cookies">
          <Cookie size={26} aria-hidden className="ck-ico" />
          <p>{t("ckText")} <Link to="/r/$slug/legal/$doc" params={{ slug, doc: "cookies" }}>{t("ckPolicy")}</Link></p>
          <div className="ck-actions">
            <button type="button" className="btn-ghost sm" onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN))}>{t("ckSet")}</button>
            <button type="button" className="ck-solid" onClick={() => decide(NONE)}>{t("ckNeed")}</button>
            <button type="button" className="ck-solid" onClick={() => decide(ALL)}>{t("ckAll")}</button>
          </div>
        </section>
      )}
      {dialog && (
        <div className="overlay ck-center" onClick={() => setDialog(false)}>
          <div className="ck-dialog" role="dialog" aria-modal="true" aria-labelledby="ck-title" onClick={(e) => e.stopPropagation()}>
            <div className="ck-head"><h2 id="ck-title">{t("cookies")}</h2><button ref={first} type="button" className="icon-btn" aria-label={t("close")} onClick={() => setDialog(false)}><X size={18} /></button></div>
            {CONSENT_CATS.map((c) => {
              const { id } = c, on = id === "need" || pick[id];
              return (
                <div key={id} className="ck-cat">
                  <div><b id={`ck-${id}`}>{c.name}</b><p>{c.help}</p></div>
                  {id === "need" ? <span className="ck-always">{t("ckAlways")}</span>
                    : <button type="button" role="switch" aria-checked={on} aria-labelledby={`ck-${id}`} className={`ck-switch ${on ? "on" : ""}`} onClick={() => setPick((p) => ({ ...p, [id]: !p[id] }))} />}
                </div>
              );
            })}
            <div className="ck-actions">
              <button type="button" className="btn-ghost sm" onClick={() => decide(pick)}>{t("ckSave")}</button>
              <button type="button" className="ck-solid" onClick={() => decide(NONE)}>{t("ckNeed")}</button>
              <button type="button" className="ck-solid" onClick={() => decide(ALL)}>{t("ckAll")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
