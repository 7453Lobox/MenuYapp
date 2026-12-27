import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Minus, Plus, ShoppingBag, Sparkles, Trash2, X } from "lucide-react";
import { uid } from "@/lib/uid";
import { country } from "@/lib/country";
import { choiceLines, needsChoice, tr, type MenuItem } from "@/lib/menu";
import { fmt, parseMoney } from "@/lib/money";
import { kindOf } from "@/lib/diner-pay";
import { lsKey } from "@/lib/tenant";
import { payName, useLang, type UiKey } from "@/i18n/site";
import { isDrinks } from "@/lib/drinks";
import { tipFor } from "@/lib/pos";
import { EMPTY_MENU, menuRowsQuery } from "@/lib/menu-query";
import { useBrand } from "@/lib/brand-context";
import { useCart } from "@/lib/cart";
import { buildMessage, checkoutSchema, lineName, lineTotal, type Checkout } from "@/lib/order";
import { playCartToggleSound, playClickSound, playOrderSuccessSound } from "@/lib/sfx";
import { submitOrder } from "@/lib/dashboard.functions";
import { allowed } from "@/lib/consent";
import { useLegalFlags, useTenant } from "@/lib/site-context";
import { siteAddress } from "@/lib/seo";
import { addSent, appLink, handoff, parseSent, SENT_EVENT, SENT_KEY, TRACK_PARAM } from "@/lib/wa-handoff";
import { tableFromParam } from "@/lib/qr-url";

type Form = { name: string; phone: string; delivery: "mesa" | "domicilio" | "recoger"; table: string; address: string; payment: string; cashWith: string; notes: string; branch: string };
const EMPTY: Form = { name: "", phone: "", delivery: "domicilio", table: "", address: "", payment: "", cashWith: "", notes: "", branch: "" };
const ERR: Partial<Record<keyof Form, UiKey>> = { name: "errName", phone: "errPhone", address: "errAddress", table: "errTable" };

const SUGGEST_DELAY = 2000;

export function CartDrawer() {
  const brand = useBrand();
  const { lines, total, count, setQty, remove, open, setOpen, add, clear } = useCart();
  // Same menu the visitor sees (admin photos, hidden and sold-out dishes), used for thumbnails and suggestions.
  const { lang, t } = useLang();
  const tenant = useTenant(), place = country(tenant.country);
  const { data: menuData = EMPTY_MENU } = useQuery(menuRowsQuery);
  const menu = menuData.menu, branches = menuData.branches;
  const thumbs = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of menu) for (const i of c.items) { const src = i.img ?? c.img; if (src) m.set(i.id, src); };
    return m;
  }, [menu]);
  // Voluntary tip (only when the restaurant uses the Caja module).
  const tipsOn = !!menuData.pos.tips;
  const tipOptions = menuData.pos.tipOptions;
  const [tipChoice, setTipChoice] = useState<"none" | number | "other">("none");
  const [tipOther, setTipOther] = useState("");
  const tipAmount = !tipsOn ? 0 : tipChoice === "none" ? 0 : tipChoice === "other" ? Math.min(Math.floor(total / 2), parseMoney(tipOther)) : tipFor(total, tipChoice);
  const tipPercent = tipsOn && typeof tipChoice === "number" ? tipChoice : null;
  const [suggestion, setSuggestion] = useState<(MenuItem & { cat: string }) | null>(null);
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);
  // Drinks, and desserts if the menu has them, are what goes with an order.
  const sides = useMemo(() => menu.filter((c) => isDrinks(c)), [menu]);
  const hasDrink = lines.some((l) => sides.some((c) => c.items.some((i) => i.id === l.itemId)));
  const saveOrder = useServerFn(submitOrder);
  const token = useRef("");
  const [sending, setSending] = useState(false);
  const [step, setStep] = useState<"cart" | "data">("cart");
  const [f, setF] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});

  const pays = menuData.pos.pay.length ? menuData.pos.pay : place.pay;
  const payment = pays.includes(f.payment) ? f.payment : pays[0]!;

  // Personal data: the customer authorizes it in every order; it is never ticked beforehand.
  const legal = useLegalFlags();
  const [agree, setAgree] = useState(false);
  const [agreeError, setAgreeError] = useState(false);

  useEffect(() => {
    try { const s = localStorage.getItem(lsKey("client")); if (s) setF((p) => ({ ...p, ...JSON.parse(s) })); } catch { /* ignore */ }
    // Table QR (/carta?mesa=5): the order opens with that table chosen, for this visit.
    try {
      const fromQr = tableFromParam(new URLSearchParams(window.location.search).get("mesa"));
      if (fromQr) sessionStorage.setItem(lsKey("mesa"), fromQr);
      const mesa = tableFromParam(sessionStorage.getItem(lsKey("mesa")));
      if (mesa) setF((p) => ({ ...p, delivery: "mesa", table: mesa }));
      // QR of a branch (/carta?sede=…): the order goes to that branch, unless the customer changes it.
      const asked = new URLSearchParams(window.location.search).get("sede") ?? "";
      if (branches.some((b) => b.id === asked)) sessionStorage.setItem(lsKey("sede"), asked);
      const sede = sessionStorage.getItem(lsKey("sede"));
      if (sede && branches.some((b) => b.id === sede)) setF((p) => ({ ...p, branch: sede }));
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", k); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Two seconds after opening the cart, suggest any drink or dessert at random if none is in the order yet.
  useEffect(() => {
    if (!open) { setSuggestion(null); setDismissed(false); return; }
    if (step !== "cart" || lines.length === 0 || hasDrink || dismissed || suggestion) return;
    const w = setTimeout(() => {
      const list = sides.flatMap((c) => c.items.map((i) => ({ ...i, cat: c.id }))).filter((i) => !i.soldOut && i.price > 0 && !needsChoice(i));
      if (list.length) setSuggestion(list[Math.floor(Math.random() * list.length)]!);
    }, SUGGEST_DELAY);
    return () => clearTimeout(w);
  }, [open, step, lines.length, hasDrink, dismissed, suggestion, sides]);
  useEffect(() => { if (hasDrink) setSuggestion(null); }, [hasDrink]);
  const addSuggestion = () => {
    if (!suggestion) return;
    playClickSound();
    add({ itemId: suggestion.id, name: suggestion.name, basePrice: suggestion.price, qty: 1, options: [] });
    toast.success(t("added", { x: tr(suggestion, lang).name }));
    setSuggestion(null);
  };

  /** The suggestion also opens its category in the menu, to see all the drinks or desserts. */
  const goToSuggested = () => {
    if (!suggestion) return;
    const { cat } = suggestion;
    playClickSound(); setOpen(false); setStep("cart");
    if (window.location.pathname.endsWith("/carta")) window.dispatchEvent(new CustomEvent("my-open-cat", { detail: cat }));
    else void navigate({ to: "/r/$slug/carta", params: { slug: tenant.slug }, hash: `cat-${cat}` });
  };

  const close = () => { playCartToggleSound(); setOpen(false); setStep("cart"); };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setF((p) => ({ ...p, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };

  useEffect(() => { token.current = ""; }, [lines, f, tipAmount]);

  // Something is missing: take the person to it and say it. A button that seems to do nothing loses the order.
  const showMissing = () => setTimeout(() => {
    const box = document.querySelector(".drawer-body.form em")?.closest<HTMLElement>("label, div");
    box?.scrollIntoView({ block: "center", behavior: "smooth" });
    box?.querySelector<HTMLElement>("select, input")?.focus({ preventScroll: true });
  }, 60);

  const send = async () => {
    if (sending) return;
    const r = checkoutSchema.safeParse({ ...f, payment });
    const needsConsent = legal.on && !agree;
    setAgreeError(needsConsent);
    if (!r.success) {
      const e: Partial<Record<keyof Form, string>> = {};
      r.error.issues.forEach((i) => { const k = String(i.path[0]) as keyof Form; e[k] = ERR[k] ? t(ERR[k]!) : i.message; });
      setErrors(e); showMissing();
      return;
    }
    const c: Checkout = r.data;
    const branch = branches.find((b) => b.id === c.branch) ?? null;
    if (branches.length > 1 && !branch) { setErrors({ branch: t("branchPick") }); showMissing(); return; }
    if (needsConsent) showMissing();
    if (lines.length === 0 || needsConsent) return;
    setSending(true);
    // Computers: the tab has to be opened during the click, or the browser blocks it.
    const how = handoff(navigator);
    const tab = how === "tab" ? window.open("", "_blank") : null;
    if (tab) { tab.document.title = "WhatsApp"; tab.document.body.textContent = t("sending"); }
    let opened = false;
    try {
      token.current ||= uid();
      const sentToken = token.current;
      const saved = await saveOrder({ data: { clientToken: token.current, checkout: c, lines, ...(legal.on ? { consent: true } : {}), ...(tipAmount > 0 ? { tip: { percent: tipPercent, amount: tipAmount } } : {}) } });
      if (!saved.ok) { toast.error(saved.error); return; }
      // The order code goes in the message so the till can confirm it arrived by WhatsApp.
      const msg = buildMessage(lines, c, new Date(), { brand, ...(branch ? { branch: branch.name } : {}), code: saved.code, track: `${siteAddress(tenant.slug)}?${TRACK_PARAM}=${sentToken}`, tip: saved.tip ?? tipAmount, tipPercent });
      if (allowed("client")) try { localStorage.setItem(lsKey("client"), JSON.stringify({ name: c.name, phone: c.phone, address: c.address })); } catch { /* ignore */ }
      playOrderSuccessSound();
      // Order registered: empty cart, back to the start, and a notice with the order number (OrderSent).
      // Each branch can have its own WhatsApp.
      const url = `https://api.whatsapp.com/send?phone=${branch?.whatsapp || brand.whatsapp}&text=${encodeURIComponent(msg)}`;
      clear(); setOpen(false); setStep("cart"); token.current = "";
      try { localStorage.setItem(lsKey("cart"), "[]"); const k = lsKey(SENT_KEY); localStorage.setItem(k, JSON.stringify(addSent(parseSent(localStorage.getItem(k)), { code: saved.code, url, at: Date.now(), token: sentToken }))); } catch { /* ignore */ }
      if (tab) { opened = true; tab.opener = null; tab.location.replace(url); }
      // The shop goes to the start first: on phones it stays there while WhatsApp opens on top. Never wait long for it.
      await Promise.race([navigate({ to: "/r/$slug", params: { slug: tenant.slug } }), new Promise((r) => setTimeout(r, 1500))]);
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      window.dispatchEvent(new Event(SENT_EVENT));
      if (!tab) window.location.assign(how === "app" ? appLink(url) : url);
    } catch {
      toast.error(t("sendErr"));
    } finally { setSending(false); if (tab && !opened) tab.close(); }
  };

  if (!open) return null;

  return (
    <div className="overlay right" onClick={close} role="presentation">
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={t("myOrder")} onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          {step === "data" ? (
            <button className="icon-btn" onClick={() => setStep("cart")} aria-label={t("back")}><ArrowLeft size={18} /></button>
          ) : <ShoppingBag size={20} />}
          <h3>{step === "cart" ? t("yourOrder", { n: count }) : t("details")}</h3>
          <button className="icon-btn" onClick={close} aria-label={t("close")}><X size={18} /></button>
        </header>

        {step === "cart" ? (
          <div className="drawer-body">
            {lines.length === 0 && <p className="empty">{t("empty")}</p>}
            {lines.map((l) => {
              const th = thumbs.get(l.itemId);
              return (
                <div className="cline" key={l.key}>
                  <div className="cline-top">
                    <div className="cline-name">{lineName(l)}</div>
                    <button className="icon-btn" onClick={() => remove(l.key)} aria-label={`${t("remove")} ${lineName(l)}`}><Trash2 size={16} /></button>
                  </div>
                  {choiceLines(l.options, fmt).map((x) => <div className="cline-sub" key={x}>{x}</div>)}
                  {l.note && <div className="cline-sub">“{l.note}”</div>}
                  <div className="cline-row">
                    {th ? <img className="cline-thumb" src={th} alt="" loading="lazy" /> : null}
                    <div className="qty sm">
                      <button onClick={() => { playClickSound(); setQty(l.key, l.qty - 1); }} aria-label={t("less")}><Minus size={14} /></button>
                      <span>{l.qty}</span>
                      <button onClick={() => { playClickSound(); setQty(l.key, l.qty + 1); }} aria-label={t("more")}><Plus size={14} /></button>
                    </div>
                    <b className="cline-price">{fmt(lineTotal(l))}</b>
                  </div>
                </div>
              );
            })}
            {suggestion && !hasDrink && (
              <div className="suggest" role="status">
                <button className="suggest-x" onClick={() => { setSuggestion(null); setDismissed(true); }} aria-label={t("close")}><X size={14} /></button>
                <button type="button" className="suggest-go" onClick={goToSuggested} aria-label={menu.find((c) => c.id === suggestion.cat)?.name ?? t("menu")} />
                {suggestion.img ? <img src={suggestion.img} alt="" className="suggest-img" /> : <span className="suggest-img ph"><Sparkles size={22} /></span>}
                <div className="suggest-txt">
                  <small><Sparkles size={12} /> {t("suggest")}</small>
                  <b>{tr(suggestion, lang).name}</b>
                  <span>{fmt(suggestion.price)}</span>
                </div>
                <button className="suggest-add" onClick={addSuggestion}><Plus size={15} /> {t("add")}</button>
              </div>
            )}
            {tipsOn && (
              <div className="tipbox">
                <p className="tip-title">{t("tip")} <small>{t("tipFor", { x: brand.name })}</small></p>
                <div className="tip-opts" role="group" aria-label={t("tip")}>
                  <button type="button" className={tipChoice === "none" ? "on" : ""} aria-pressed={tipChoice === "none"} onClick={() => setTipChoice("none")}>{t("tipNo")}</button>
                  {tipOptions.map((pct) => (
                    <button key={pct} type="button" className={tipChoice === pct ? "on" : ""} aria-pressed={tipChoice === pct} onClick={() => { playClickSound(); setTipChoice(pct); }}>
                      {pct}%<small>{fmt(tipFor(total, pct))}</small>
                    </button>
                  ))}
                  <button type="button" className={tipChoice === "other" ? "on" : ""} aria-pressed={tipChoice === "other"} onClick={() => setTipChoice("other")}>{t("tipOther")}</button>
                </div>
                {tipChoice === "other" && (
                  <label className="lbl tip-other">{t("tipAsk")}
                    <input className="field" inputMode="decimal" maxLength={9} value={tipOther} onChange={(e) => setTipOther(e.target.value.replace(/[^\d.,]/g, ""))} autoFocus />
                    {parseMoney(tipOther) > Math.floor(total / 2) && <small className="hint">{t("max", { x: fmt(Math.floor(total / 2)) })}</small>}
                  </label>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="drawer-body form">
            {branches.length > 1 && (
              <label className="lbl">{t("branch")}<select className="field" value={f.branch} onChange={(e) => set("branch", e.target.value)}>
                <option value="">{t("branchPick")}</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}{b.address ? ` · ${b.address}` : ""}</option>)}
              </select>{errors.branch && <em>{errors.branch}</em>}</label>
            )}
            <label className="lbl">{t("name")}<input className="field" autoComplete="name" value={f.name} maxLength={60} onChange={(e) => set("name", e.target.value)} />{errors.name && <em>{errors.name}</em>}</label>
            <label className="lbl">{t("phone")}<input className="field" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} maxLength={18} onChange={(e) => set("phone", e.target.value.replace(/[^\d+ ]/g, ""))} placeholder={place.phoneHint} />{errors.phone && <em>{errors.phone}</em>}</label>
            <div className="lbl">{t("delivery")}
              <div className="seg three">
                <button type="button" className={f.delivery === "mesa" ? "on" : ""} onClick={() => set("delivery", "mesa")}>{t("table")}</button>
                <button type="button" className={f.delivery === "domicilio" ? "on" : ""} onClick={() => set("delivery", "domicilio")}>{t("home")}</button>
                <button type="button" className={f.delivery === "recoger" ? "on" : ""} onClick={() => set("delivery", "recoger")}>{t("pickup")}</button>
              </div>
            </div>
            {f.delivery === "mesa" && (
              <label className="lbl">{t("tableNo")}<input className="field" inputMode="numeric" value={f.table} maxLength={10} onChange={(e) => set("table", e.target.value)} />{errors.table && <em>{errors.table}</em>}</label>
            )}
            {f.delivery === "domicilio" && (
              <label className="lbl">{t("address")}<input className="field" value={f.address} maxLength={140} onChange={(e) => set("address", e.target.value)} placeholder={t("addressPh")} />{errors.address && <em>{errors.address}</em>}</label>
            )}
            <div className="lbl">{t("payment")}
              <div className="seg wrap">
                {pays.map((p) => <button key={p} type="button" className={payment === p ? "on" : ""} aria-pressed={payment === p} onClick={() => set("payment", p)}>{payName(lang, p)}</button>)}
              </div>
              {payment !== "Efectivo" && (!menuData.pos.payData || kindOf(payment) !== "local") && <small className="hint">{t(menuData.pos.payData ? "payAfter" : "payHint")}</small>}
            </div>
            {payment === "Efectivo" && (
              <label className="lbl">{t("cashWith")} <input className="field" inputMode="numeric" value={f.cashWith} maxLength={12} onChange={(e) => set("cashWith", e.target.value)} /></label>
            )}
            <label className="lbl">{t("notes")}<textarea className="field" rows={2} maxLength={200} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></label>
            {legal.on && (
              <div className="agree">
                <label><input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setAgreeError(false); }} aria-invalid={agreeError} />
                  <span>{t("agree1")}<a href={`/r/${tenant.slug}/legal/datos`} target="_blank" rel="noopener">{t("agree2")}</a>{t("agree3")}<a href={`/r/${tenant.slug}/legal/terminos`} target="_blank" rel="noopener">{t("agree4")}</a>.</span></label>
                {agreeError && <em role="alert">{t("agreeErr")}</em>}
              </div>
            )}
          </div>
        )}

        {lines.length > 0 && (
          <footer className="drawer-foot">
            {tipAmount > 0 && <>
              <div className="totalrow sub"><span>{t("subtotal")}</span><span>{fmt(total)}</span></div>
              <div className="totalrow sub"><span>{t("tip")}{tipPercent ? ` (${tipPercent}%)` : ""}</span><span>{fmt(tipAmount)}</span></div>
            </>}
            <div className="totalrow"><span>{t("total")}</span><b>{fmt(total + tipAmount)}</b></div>
            {f.delivery === "domicilio" && step === "data" && <small className="hint">{t("deliveryFee")}</small>}
            {step === "cart"
              ? <button className="btn-fire" onClick={() => { playClickSound(); setStep("data"); }}>{t("next")}</button>
              : <button className="btn-wa" onClick={send} disabled={sending}>{sending ? t("sending") : t("send")}</button>}
          </footer>
        )}
      </aside>
    </div>
  );
}
