import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Box, Check, ChevronDown, Clock3 } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { fill } from "@/i18n/sales";
import { LANG_LOCALE } from "@/i18n/langs";
import { CURRENCIES, type Currency } from "@/lib/country";
import { money } from "@/lib/money";
import { TEMPLATES } from "@/templates/registry";
import { useSales } from "./context";
import { HeroOrder } from "./HeroOrder";
import { MiniMenu } from "./MiniMenu";
import { MODULE_SLUGS, NICHE_SLUGS } from "./Shell";

const Stage = lazy(() => import("@/components/site/ArViewer").then((m) => ({ default: m.ModelStage })));
export const Head = ({ title, lead, id }: { title: string; lead?: string; id?: string }) => <div className="sl-head"><Reveal><h2 id={id}>{title}</h2></Reveal>{lead && <Reveal delay={90}><p>{lead}</p></Reveal>}</div>;
export const Points = ({ list }: { list: string[] }) => <ul className="sl-points">{list.map((p) => <li key={p}><Check size={17} strokeWidth={3} aria-hidden />{p}</li>)}</ul>;

export function Hero() {
  const { t, to } = useSales(), h = t.hero, [a, b] = h.title.split("\n");
  return (
    <section className="sl-hero" data-parallax>
      <div className="sl-wrap sl-hero-in">
        <div className="sl-hero-copy">
          <h1>{a}<br /><em>{b}</em></h1>
          <p>{h.lead}</p>
          <div className="sl-ctas"><a className="btn-fire" href={to("/crear")}>{h.free} <ArrowRight size={18} /></a><a className="btn-ghost" href={to("/llave-en-mano")}>{h.custom}</a></div>
          <small>{h.note}</small>
          <ul className="sl-badges">{h.badges.map((x) => <li key={x}><Check size={16} strokeWidth={3} aria-hidden />{x}</li>)}</ul>
        </div>
        <HeroOrder />
      </div>
    </section>
  );
}
export function Ways() {
  const { t, to } = useSales(), w = t.ways;
  return (
    <section className="sl-sec" id="empezar"><div className="sl-wrap"><Head title={w.title} lead={w.lead} />
      <div className="sl-ways">
        <Reveal kind="card" className="a"><h3>{w.diy.name}</h3><p>{w.diy.text}</p><Points list={w.diy.points} /><div className="sl-way-end"><a className="btn-fire" href={to("/plantillas")}>{w.diy.cta}</a><span><Clock3 size={16} aria-hidden /> {w.diy.time}</span></div></Reveal>
        <Reveal kind="card" delay={120} className="b"><h3>{w.done.name}</h3><p>{w.done.text}</p><Points list={w.done.points} /><div className="sl-way-end"><a className="btn-fire" href={to("/llave-en-mano")}>{w.done.cta}</a><span><Clock3 size={16} aria-hidden /> {w.done.time}</span></div></Reveal>
      </div></div></section>
  );
}
const STEP_IMG = ["/s/crear.webp", "/s/carta.webp", "/s/cocina.webp"];
export function How() {
  const { t } = useSales();
  return (
    <div className="pin-host"><section className="hw-steps sl-how" data-steps data-count={3} data-step="0" id="como-funciona"><div className="sl-wrap hw-steps-grid">
      <div><h2>{t.how.title}</h2>
        <ol className="hw-step-list">{t.how.steps.map(([a, b], i) => <li key={a} className="hw-step" data-i={i}><b>{i + 1}</b><div><h3>{a}</h3><p>{b}</p><div className="hw-step-photo-m"><img src={STEP_IMG[i]} alt="" loading="lazy" /></div></div></li>)}</ol>
        <div className="hw-step-progress" aria-hidden><i /></div></div>
      <div className="hw-stage" aria-hidden>{STEP_IMG.map((s, i) => <div key={s} className="hw-stage-slide" data-i={i}><img src={s} alt="" loading="lazy" /></div>)}</div>
    </div></section></div>
  );
}
/** The model is downloaded when the section is close, or on tap when the visitor saves data. */
export function Ar({ full = false }: { full?: boolean }) {
  const { t, to } = useSales(), a = t.ar, box = useRef<HTMLDivElement>(null), [on, setOn] = useState(false);
  useEffect(() => {
    const c = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (c?.saveData || !box.current) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setOn(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(box.current); return () => io.disconnect();
  }, []);
  const model = { glb: "/t/3d/hamburguesa.glb", usdz: "/t/3d/hamburguesa.usdz", poster: "/t/3d/hamburguesa.webp" };
  return (
    <section className="sl-ar" id="menu-3d"><div className="sl-ar-frame" data-expand><div className="sl-wrap sl-ar-in">
      <div>{full ? <h1>{a.title}</h1> : <h2>{a.title}</h2>}<p>{a.lead}</p>
        <ul>{a.points.map(([b, c]) => <li key={b}><b>{b}</b><span>{c}</span></li>)}</ul>
        <a className="btn-fire" href={full ? `${to("/llave-en-mano")}?tema=ar` : to("/menu-3d")}>{full ? t.price.talk : a.cta} <ArrowRight size={18} /></a></div>
      <div className="sl-ar-stage" ref={box}>{on ? <Suspense fallback={null}><Stage model={model} name={a.title} texts={{ loading: a.loading, failed: a.failed, ar: a.view, hint: a.hint, phone: a.phone }} /></Suspense>
        : <button type="button" onClick={() => setOn(true)}><img src={model.poster} alt="" loading="lazy" /><span className="btn-fire"><Box size={18} /> {a.start}</span></button>}</div>
    </div></div></section>
  );
}
/** Slider limits per currency, in whole units (pesos, or euros and dollars). */
const TICKET: Record<Currency, [min: number, max: number, step: number, start: number]> = { COP: [10000, 200000, 1000, 35000], MXN: [60, 1200, 10, 220], EUR: [5, 90, 1, 18], USD: [5, 100, 1, 20], BRL: [15, 400, 5, 60] };
export function Roi() {
  const { t, currency, to, lang } = useSales(), r = t.roi, id = useId(), lim = TICKET[currency];
  const [covers, setCovers] = useState(80), [days, setDays] = useState(26), [own, setOwn] = useState<{ c: Currency; v: number } | null>(null);
  const ticket = own?.c === currency ? own.v : lim[3], unit = 10 ** CURRENCIES[currency].decimals;
  const month = covers * ticket * days, m = (n: number) => money(Math.round(n) * unit, currency);
  const row = (key: string, label: string, value: number, text: string, min: number, max: number, step: number, set: (n: number) => void) => (
    <div className="sl-slide"><label htmlFor={id + key}>{label}</label><output htmlFor={id + key}>{text}</output><input id={id + key} type="range" min={min} max={max} step={step} value={value} style={{ "--v": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => set(Number(e.target.value))} /></div>
  );
  const range = (k: number) => fill(r.range, { a: m(month * 0.12 * k), b: m(month * 0.18 * k) });
  return (
    <section className="sl-sec sl-roi" id="calculadora"><div className="sl-wrap"><Head title={r.title} lead={r.lead} />
      <div className="sl-roi-in"><div>
        {row("c", r.covers, covers, covers.toLocaleString(LANG_LOCALE[lang]), 10, 600, 5, setCovers)}
        {row("t", r.ticket, ticket, m(ticket), lim[0], lim[1], lim[2], (v) => setOwn({ c: currency, v }))}
        {row("d", r.days, days, String(days), 8, 31, 1, setDays)}
      </div><div className="sl-roi-out" aria-live="polite">
        <p>{fill(r.now, { x: m(month) })}</p>
        <div><span>{r.month}</span><b>{range(1)}</b></div><div className="big"><span>{r.year}</span><b>{range(12)}</b></div>
        <a className="btn-fire" href={to("/crear")}>{r.cta} <ArrowRight size={18} /></a><small>{r.note}</small>
      </div></div></div></section>
  );
}
export function TemplateCard({ x }: { x: (typeof TEMPLATES)[number] }) {
  const { t, to, currency } = useSales();
  return <article className="sl-tpl"><MiniMenu t={x} currency={currency} /><h3>{x.name}</h3><p>{t.tpl.items[x.id]}</p><div><a className="btn-fire sm" href={`${to("/crear")}?plantilla=${x.id}`}>{t.tpl.use}</a><a className="sl-link" href={`/demo/${x.id}`} target="_blank" rel="noopener">{t.tpl.demo}</a></div></article>;
}
export function TemplateRail() {
  const { t, to } = useSales();
  return (
    <div className="pin-host"><section className="sl-rail" data-rail id="plantillas">
      <div className="sl-wrap sl-rail-head"><div><h2>{t.tpl.title}</h2><p>{t.tpl.lead}</p></div><a className="btn-ghost" href={to("/plantillas")}>{t.tpl.all}</a><i className="sl-bar" aria-hidden><b data-rail-bar /></i></div>
      <div className="hw-track" data-track>{TEMPLATES.map((x) => <TemplateCard key={x.id} x={x} />)}</div>
    </section></div>
  );
}
export function Modules() {
  const { t, to, data } = useSales(), [k, setK] = useState<(typeof MODULE_SLUGS)[number]>("caja"), now = t.features[k]!;
  return (
    <section className="sl-sec" id="caracteristicas"><div className="sl-wrap"><Head title={t.mods.title} lead={t.mods.lead} />
      <div className="sl-mods"><div className="sl-mod-list" role="group" aria-label={t.nav.features}>{MODULE_SLUGS.map((m) => <button key={m} type="button" aria-pressed={k === m} className={k === m ? "on" : ""} onClick={() => setK(m)}>{t.features[m]!.name}{m === "factura" && data.pricing.modules.facturacion.soon && <em>{t.mods.soon}</em>}</button>)}</div>
        <div className="sl-mod-view" key={k}><Shot k={k} alt={now.name} /><div><h3>{now.title}</h3><p>{now.lead}</p><Points list={now.points} /><a className="sl-link" href={to(`/caracteristicas/${k}`)}>{t.mods.more} <ArrowRight size={16} /></a></div></div></div>
    </div></section>
  );
}
/** Real captures of the product. */
export const Shot = ({ k, alt }: { k: string; alt: string }) => <figure className="sl-shot"><img src={`/s/${k}.webp`} alt={alt} loading="lazy" width={1280} height={800} /></figure>;
export function Niches() {
  const { t, to } = useSales(), img: Record<string, string> = { hamburgueserias: "brasa-a", pizzerias: "pizzeria-a", sushi: "minimal-a", cafeterias: "cafe-a", bares: "nocturno-a", "comida-rapida": "street-a", saludable: "saludable-a", "alta-cocina": "gourmet-a" };
  return <section className="sl-sec"><div className="sl-wrap"><Head title={t.niche.title} /><div className="sl-niches">{NICHE_SLUGS.map((k, i) => <Reveal key={k} kind="photo" delay={(i % 4) * 70}><a href={to(`/para/${k}`)}><img src={`/t/${img[k]}.webp`} alt="" loading="lazy" /><b>{t.niche.items[k]!.name}</b></a></Reveal>)}</div></div></section>;
}
export function Faq({ full = false, h1 = false }: { full?: boolean; h1?: boolean }) {
  const { t, to, wa } = useSales(), list = full ? t.faq.items : t.faq.items.slice(0, 7);
  return (
    <section className="sl-sec" id="preguntas"><div className="sl-wrap sl-faq"><div>{h1 ? <h1>{t.faq.title}</h1> : <h2>{t.faq.title}</h2>}<a className="btn-wa" href={wa()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> {t.final.wa}</a>{!full && <a className="sl-link" href={to("/preguntas")}>{t.mods.more} <ArrowRight size={16} /></a>}</div>
      <div>{list.map(([q, a], i) => <details key={q} open={i === 0} name="faq"><summary>{q}<ChevronDown size={20} aria-hidden /></summary><p>{a}</p></details>)}</div></div></section>
  );
}
export function Final({ children }: { children?: ReactNode }) {
  const { t, to, wa } = useSales();
  return <section className="sl-final"><div className="sl-wrap"><Reveal><h2>{t.final.title}</h2></Reveal><p>{t.final.text}</p><div className="sl-ctas"><a className="btn-fire dark" href={to("/crear")}>{t.nav.create} <ArrowRight size={18} /></a><a className="btn-ghost" href={wa()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> {t.final.wa}</a></div>{children}</div></section>;
}
