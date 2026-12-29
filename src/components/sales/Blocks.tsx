import { useId, useState, type ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, Clock3 } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { fill } from "@/i18n/sales";
import { LANG_LOCALE } from "@/i18n/langs";
import { CURRENCIES, type Currency } from "@/lib/country";
import { money } from "@/lib/money";
import { TEMPLATES } from "@/templates/registry";
import { useSales } from "./context";
import { ArPhone } from "./ArPhone";
import { HeroOrder } from "./HeroOrder";
import { MiniMenu } from "./MiniMenu";
import { Styles } from "./Styles";
import { MODULE_SLUGS, NICHE_SLUGS } from "./Shell";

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
          <small className="sl-note">{h.note}</small>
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
export function Ar({ full = false }: { full?: boolean }) {
  const { t, to } = useSales(), a = t.ar;
  return (
    <section className="sl-ar" id="menu-3d"><div className="sl-ar-frame" data-expand><div className="sl-wrap sl-ar-in">
      <div>{full ? <h1>{a.title}</h1> : <h2>{a.title}</h2>}<p>{a.lead}</p>
        <ul>{a.points.map(([b, c]) => <li key={b}><b>{b}</b><span>{c}</span></li>)}</ul>
        <a className="btn-fire" href={full ? `${to("/llave-en-mano")}?tema=ar` : to("/menu-3d")}>{full ? t.price.talk : a.cta} <ArrowRight size={18} /></a></div>
      <ArPhone />
    </div></div></section>
  );
}
/** Slider limits per currency, in whole units (pesos, or euros and dollars). */
const TICKET: Record<Currency, [min: number, max: number, step: number, start: number]> = { COP: [10000, 200000, 1000, 35000], MXN: [60, 1200, 10, 220], EUR: [5, 90, 1, 18], USD: [5, 100, 1, 20], BRL: [15, 400, 5, 60] };
/** Sales through delivery apps per month, same units. */
const APPS: Record<Currency, [min: number, max: number, step: number, start: number]> = { COP: [500_000, 60_000_000, 500_000, 5_000_000], MXN: [2000, 300_000, 1000, 25_000], EUR: [200, 20_000, 100, 2000], USD: [200, 20_000, 100, 2000], BRL: [500, 80_000, 500, 8000] };
export function Roi() {
  const { t, currency, to, lang } = useSales(), r = t.roi, id = useId(), lim = TICKET[currency];
  const [covers, setCovers] = useState(80), [days, setDays] = useState(26), [own, setOwn] = useState<{ c: Currency; v: number } | null>(null);
  const [save, setSave] = useState(false), [rate, setRate] = useState(10), [apps, setApps] = useState<{ c: Currency; v: number } | null>(null), al = APPS[currency], sold = apps?.c === currency ? apps.v : al[3];
  const ticket = own?.c === currency ? own.v : lim[3], unit = 10 ** CURRENCIES[currency].decimals;
  const month = covers * ticket * days, m = (n: number) => money(Math.round(n) * unit, currency);
  const row = (key: string, label: string, value: number, text: string, min: number, max: number, step: number, set: (n: number) => void) => (
    <div className="sl-slide"><label htmlFor={id + key}>{label}</label><output htmlFor={id + key}>{text}</output><input id={id + key} type="range" min={min} max={max} step={step} value={value} style={{ "--v": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => set(Number(e.target.value))} /></div>
  );
  const range = (k: number) => fill(r.range, { a: m(month * 0.12 * k), b: m(month * 0.18 * k) });
  return (
    <section className="sl-sec sl-roi" id="calculadora"><div className="sl-wrap"><Head title={save ? r.saveTitle : r.title} lead={r.lead} />
      <div className="sl-seg" role="group" aria-label={t.nav.roi}>{[r.more, r.save].map((x, i) => <button key={x} type="button" aria-pressed={save === !!i} className={save === !!i ? "on" : ""} onClick={() => setSave(!!i)}>{x}</button>)}</div>
      {save ? <div className="sl-roi-in"><div>
        {row("s", r.sales, sold, m(sold), al[0], al[1], al[2], (v) => setApps({ c: currency, v }))}
        {row("r", r.rate, rate, `${rate} %`, 0, 40, 1, setRate)}
      </div><div className="sl-roi-out" aria-live="polite">
        <div><span>{r.lostMonth}</span><b>{m((sold * rate) / 100)}</b></div><div className="big lost"><span>{r.lostYear}</span><b>{m((sold * rate * 12) / 100)}</b></div>
        <p>{r.saveText}</p><a className="btn-fire" href={to("/crear")}>{t.hero.free} <ArrowRight size={18} /></a><small>{r.saveNote}</small>
      </div></div> : <div className="sl-roi-in"><div>
        {row("c", r.covers, covers, covers.toLocaleString(LANG_LOCALE[lang]), 10, 600, 5, setCovers)}
        {row("t", r.ticket, ticket, m(ticket), lim[0], lim[1], lim[2], (v) => setOwn({ c: currency, v }))}
        {row("d", r.days, days, String(days), 8, 31, 1, setDays)}
      </div><div className="sl-roi-out" aria-live="polite">
        <p>{fill(r.now, { x: m(month) })}</p>
        <div><span>{r.month}</span><b>{range(1)}</b></div><div className="big"><span>{r.year}</span><b>{range(12)}</b></div>
        <a className="btn-fire" href={to("/crear")}>{r.cta} <ArrowRight size={18} /></a><small>{r.note}</small>
      </div></div>}</div></section>
  );
}
/** Poster of the template in its full height, with its two actions. */
export function TemplateCard({ x, eager = false }: { x: (typeof TEMPLATES)[number]; eager?: boolean }) {
  const { t, to } = useSales();
  return <article className="sl-tpl" id={x.id}><a className="sl-poster" href={`/demo/${x.id}`} target="_blank" rel="noopener" tabIndex={-1} aria-hidden><img src={`/t/portada-${x.id}-960.webp`} srcSet={`/t/portada-${x.id}-560.webp 560w, /t/portada-${x.id}-960.webp 960w`} sizes="(max-width: 639px) 92vw, (max-width: 999px) 46vw, 390px" width={960} height={1431} alt="" loading={eager ? "eager" : "lazy"} /></a><h3>{x.name}</h3><p>{t.tpl.items[x.id]}</p><div><a className="btn-fire sm" href={`${to("/crear")}?plantilla=${x.id}`}>{t.tpl.use}</a><a className="sl-link" href={`/demo/${x.id}`} target="_blank" rel="noopener">{t.tpl.demo}</a></div><h4>{t.tpl.styles}</h4><Styles tpl={x.id} /></article>;
}
export function TemplateRail() {
  const { t, to, currency } = useSales();
  return (
    <div className="pin-host"><section className="sl-rail" data-rail id="plantillas">
      <div className="sl-wrap sl-rail-head"><div><h2>{t.tpl.title}</h2><p>{t.tpl.lead}</p></div><a className="btn-ghost" href={to("/plantillas")}>{t.tpl.all}</a><i className="sl-bar" aria-hidden><b data-rail-bar /></i></div>
      <div className="hw-track" data-track>{TEMPLATES.map((x) => <a key={x.id} className="sl-tpl sl-tpl-link" href={`${to("/plantillas")}#${x.id}`}><MiniMenu t={x} currency={currency} /><b>{x.name}</b><span>{t.tpl.items[x.id]}</span></a>)}</div>
    </section></div>
  );
}
/** Same pinned scroll as «Cómo funciona»: each module lights up beside its own capture. On phones it is a list that opens. */
export function Modules() {
  const { t, to, data } = useSales(), n = MODULE_SLUGS.length;
  const show = (i: number) => (e: React.MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.closest<HTMLElement>("[data-steps]")!;
    // The scroll animation answers when it is on; without it, the click changes the image by itself.
    if (box.dispatchEvent(new CustomEvent("go-step", { detail: i, cancelable: true }))) box.dataset["step"] = box.dataset["step"] === String(i) ? "" : String(i);
  };
  return (
    <div className="pin-host"><section className="hw-steps sl-how sl-mods" data-steps data-count={n} data-pace="0.55" data-step="0" id="caracteristicas"><div className="sl-wrap">
      <div className="sl-mods-head"><h2>{t.mods.title}</h2><p>{t.mods.lead}</p></div>
      <div className="hw-steps-grid"><div>
        <ol className="hw-step-list">{MODULE_SLUGS.map((k, i) => { const f = t.features[k]!; return <li key={k} className="hw-step" data-i={i}><h3><button type="button" onClick={show(i)}>{f.name}<ChevronDown size={20} aria-hidden /></button>{k === "factura" && data.pricing.modules.facturacion.soon && <em>{t.mods.soon}</em>}</h3>
          <div className="sl-mod-more"><div><p>{f.lead}</p><div className="sl-mod-pts"><Points list={f.points} /></div><a className="sl-link" href={to(`/caracteristicas/${k}`)}>{t.mods.more}<span className="sr-only"> · {f.name}</span> <ArrowRight size={16} aria-hidden /></a></div></div></li>; })}</ol>
        <div className="hw-step-progress" aria-hidden><i /></div></div>
      <div className="hw-stage" aria-hidden>{MODULE_SLUGS.map((k, i) => <div key={k} className="hw-stage-slide" data-i={i}><img src={`/s/${k}.webp`} alt="" loading="lazy" /></div>)}</div></div>
    </div></section></div>
  );
}
/** Real captures of the product. */
export const Shot = ({ k, alt }: { k: string; alt: string }) => <figure className="sl-shot"><img src={`/s/${k}.webp`} alt={alt} loading="lazy" width={1280} height={800} /></figure>;
export function Niches() {
  const { t, to } = useSales(), img: Record<string, string> = { hamburgueserias: "d/brasa-clasica-de-brasa", pizzerias: "d/pizzeria-margarita", sushi: "minimal-a", cafeterias: "d/cafe-latte-de-vainilla", bares: "d/nocturno-old-fashioned", "comida-rapida": "d/street-combo-perro", saludable: "d/saludable-bowl-vegano", "alta-cocina": "d/gourmet-pesca-de-linea" };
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
  return <section className="sl-final"><div className="sl-wrap"><Reveal><h2>{t.final.title}</h2></Reveal><p>{t.final.text}</p><div className="sl-ctas"><a className="btn-fire dark" href={to("/crear")}>{t.hero.free} <ArrowRight size={18} /></a><a className="btn-ghost" href={wa()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> {t.final.wa}</a></div><small className="sl-note">{t.hero.note}</small>{children}</div></section>;
}
