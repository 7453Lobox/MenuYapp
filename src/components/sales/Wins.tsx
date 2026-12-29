import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check } from "lucide-react";
import { fill } from "@/i18n/sales";
import { money } from "@/lib/money";
import { samplePrice } from "@/templates/registry";
import { QUOTES } from "@/i18n/sales/quotes";
import { Head } from "./Blocks";
import { useSales } from "./context";

/** Counts 0…n-1 in a loop, only while the drawing is on screen. With reduced motion it stays on the last scene. */
function useBeat(n: number, ms: number) {
  const ref = useRef<HTMLDivElement>(null), [i, setI] = useState(n - 1);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (e?.isIntersecting) { setI(0); timer = window.setInterval(() => setI((x) => (x + 1) % n), ms); }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); clearInterval(timer); };
  }, [n, ms]);
  return [ref, i] as const;
}
const Card = ({ k, text, to, more, children }: { k: string; text: string[]; to: string; more: string; children: ReactNode }) => (
  <article className={`wn wn-${k}`}>{children}<h3>{text[0]}</h3><p>{text[1]}</p><a className="sl-link" href={to}>{more}<span className="sr-only"> · {text[0]}</span> <ArrowRight size={16} aria-hidden /></a></article>
);

/** What the guest taps on the phone travels to the kitchen and changes state there. */
function Order() {
  const { t } = useSales(), w = t.wins, [ref, i] = useBeat(5, 1500), dish = t.hero.dishes[0]!, at = i - 2;
  return (
    <div ref={ref} className="wn-pic wn-order" aria-hidden data-i={i}><em>{w.example}</em>
      <div className="wn-tel"><i /><img src="/t/brasa-a.webp" alt="" width={64} height={64} loading="lazy" /><b>{dish[0]}</b><small>{dish[1]}</small><u className={i > 0 ? "on" : ""}>{i > 0 ? <Check size={14} strokeWidth={3} /> : "+"}</u></div>
      <span className="wn-road"><i /></span>
      <div className="wn-kds">{[w.new, w.cooking, w.ready].map((s, k) => <div key={s} className={at === k ? "on" : ""}><span>{s}</span></div>)}
        <div className="wn-tkt" style={{ "--at": Math.max(0, at), opacity: at < 0 ? 0 : 1 } as React.CSSProperties}><b>1 x {dish[0]}</b><small>{dish[1]}</small></div></div>
    </div>
  );
}
/** 0 free · 1 eating · 2 to pay */
const FLOOR = [[0, 1, 1, 0, 2, 1], [1, 1, 1, 0, 2, 1], [1, 1, 2, 0, 0, 1], [1, 2, 2, 1, 0, 1], [1, 0, 2, 1, 0, 2]];
function Floor() {
  const { t } = useSales(), w = t.wins, [ref, i] = useBeat(FLOOR.length, 1700), name = [w.freeT, w.busy, w.pay];
  return <div ref={ref} className="wn-pic wn-floor" aria-hidden><em>{w.example}</em>{FLOOR[i]!.map((s, k) => <div key={k} data-s={s}><b>{k + 1}</b><span>{name[s]}</span></div>)}</div>;
}
/** Running total of the day, in pesos: sample figures. */
const DAY = [38_000, 122_000, 214_000, 398_000, 470_000, 655_000, 812_000];
function Day() {
  const { t, currency } = useSales(), w = t.wins, [ref, i] = useBeat(DAY.length + 1, 1000), at = Math.min(i, DAY.length - 1), last = DAY.length - 1;
  const xy = DAY.map((v, k) => [(k / last) * 100, 56 - (v / DAY[last]!) * 50] as const), line = xy.map(([x, y], k) => `${k ? "L" : "M"}${x} ${y}`).join("");
  const goal = samplePrice(DAY[at]!, currency), shown = useCount(goal);
  return (
    <div ref={ref} className="wn-pic wn-day" aria-hidden><em>{w.example}</em><span>{w.today}</span><strong>{money(shown, currency)}</strong>
      <div className="wn-line" style={{ "--x": `${xy[at]![0]}%`, "--y": `${(xy[at]![1] / 60) * 100}%` } as React.CSSProperties}><svg viewBox="0 0 100 60" preserveAspectRatio="none"><path d={`${line}L100 60L0 60Z`} className="f" /><path d={line} className="l" vectorEffect="non-scaling-stroke" /></svg><i /></div>
    </div>
  );
}
/** Slides from the previous number to the new one. */
function useCount(goal: number) {
  const [n, setN] = useState(goal), from = useRef(goal);
  useEffect(() => {
    const a = from.current, t0 = performance.now(); let id = 0;
    if (a === goal) return;
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / 600), v = p === 1 ? goal : Math.round(a + (goal - a) * (1 - (1 - p) ** 3)); from.current = v; setN(v); if (p < 1) id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [goal]);
  return n;
}
const SOLD = [[12, 9, 14], [18, 17, 15], [21, 26, 17], [29, 31, 18]], DISH = ["/t/d/brasa-clasica-de-brasa.webp", "/t/d/brasa-punta-de-anca.webp", "/t/d/brasa-limonada-de-panela.webp"];
function Top() {
  const { t } = useSales(), w = t.wins, [ref, i] = useBeat(SOLD.length, 1800), now = SOLD[i]!, order = [...now.keys()].sort((a, b) => now[b]! - now[a]!), max = Math.max(...now);
  return (
    <div ref={ref} className="wn-pic wn-top" aria-hidden><em>{w.example}</em><span>{w.top}</span>
      <div>{now.map((n, k) => <div key={k} style={{ "--r": order.indexOf(k) } as React.CSSProperties}><img src={DISH[k]} alt="" width={40} height={40} loading="lazy" /><p><b>{w.sold[k]}</b><i style={{ transform: `scaleX(${n / max})` }} /></p><strong>{n}</strong></div>)}</div>
    </div>
  );
}
const TILL = [412_000, 268_000, 132_000];
function Till() {
  const { t, currency } = useSales(), w = t.wins, [ref, i] = useBeat(6, 1000);
  return (
    <div ref={ref} className="wn-pic wn-till" aria-hidden><em>{w.example}</em>
      {[w.cash, w.card, w.transfer].map((n, k) => <p key={n} className={i > k ? "on" : ""}><i>{i > k && <Check size={13} strokeWidth={4} />}</i><span>{n}</span><b>{money(samplePrice(TILL[k]!, currency), currency)}</b></p>)}
      <div className={i > 3 ? "on" : ""}><span>{w.diff} <b>{money(0, currency)}</b></span><strong><Check size={16} strokeWidth={3} /> {w.ok}</strong></div>
    </div>
  );
}
export function Wins() {
  const { t, to } = useSales(), w = t.wins, at = (k: string) => to(`/caracteristicas/${k}`), more = t.mods.more;
  return (
    <section className="sl-sec sl-wins" id="ventajas"><div className="sl-wrap"><Head title={w.title} lead={w.lead} />
      <div className="wn-grid">
        <Card k="a" text={w.errors} to={at("cocina")} more={more}><Order /></Card>
        <Card k="b" text={w.sales} to={at("panel")} more={more}><Day /></Card>
        <Card k="c" text={w.control} to={at("mesero")} more={more}><Floor /></Card>
        <Card k="d" text={w.clarity} to={at("panel")} more={more}><Top /></Card>
        <Card k="e" text={w.calm} to={at("caja")} more={more}><Till /></Card>
      </div></div></section>
  );
}
/** Everyday problems beside what changes. */
export function Pains() {
  const { t, to } = useSales(), p = t.pains;
  return (
    <section className="sl-sec sl-pains" id="problemas"><div className="sl-wrap"><Head title={p.title} lead={p.lead} />
      <div className="pn-head" aria-hidden><b>{p.today}</b><b>{p.then}</b></div>
      <ul>{p.rows.map(([a, b]) => <li key={a}><p><span>{p.today}: </span>{a}</p><p><Check size={20} strokeWidth={3} aria-hidden /><span className="sr-only">{p.then}: </span>{b}</p></li>)}</ul>
      <div className="pn-end"><a className="btn-fire" href={to("/crear")}>{p.cta} <ArrowRight size={18} /></a><small className="sl-note">{t.hero.note}</small></div>
    </div></section>
  );
}
/** Real customers only. Hidden while the list is empty. */
export function Quotes() {
  const { t } = useSales();
  if (!QUOTES.length) return null;
  return <section className="sl-sec"><div className="sl-wrap"><Head title={t.quotes.title} /><div className="sl-quotes">{QUOTES.map((q) => <figure key={q.name}><blockquote>{q.text}</blockquote><figcaption><b>{q.name}</b> {q.place}</figcaption></figure>)}</div></div></section>;
}
export const perDay = (text: string, year: number, month: number, price: (n: number) => string) => fill(text, { x: price(Math.round((year + month * 12) / 365)) });
