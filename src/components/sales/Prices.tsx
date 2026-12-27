import { useState } from "react";
import { ArrowRight, Check, Minus, Plus } from "lucide-react";
import { fill } from "@/i18n/sales";
import { annualPrice, MODULE_KEYS, NO_MODULES, normalizeMode, packApplies, planQuote, toggleModule, type ModuleKey, type Modules, type PlanId, type SiteMode } from "@/lib/billing";
import { Head, Points } from "./Blocks";
import { useSales } from "./context";
import { CurrencyPicker } from "./Shell";
import { perDay } from "./Wins";

const FEATURE: Record<ModuleKey, string> = { caja: "caja", cocina: "cocina", mesero: "mesero", domicilios: "domicilios", facturacion: "factura", ar: "ar", pagos: "pagos" };
export function Prices({ builder = false, h1 = false }: { builder?: boolean; h1?: boolean }) {
  const { t, data, price, to, converted, currency } = useSales(), p = t.price, pr = data.pricing, [mode, setMode] = useState<"full" | "menu">("full"), [all, setAll] = useState<PlanId | null>(null);
  return (
    <section className="sl-sec" id="precios"><div className="sl-wrap">
      {h1 ? <div className="sl-head"><h1>{p.title}</h1><p>{p.lead}</p></div> : <Head title={p.title} lead={p.lead} />}
      <div className="sl-price-tools"><div className="sl-seg" role="group" aria-label={p.site}>{(["full", "menu"] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{m === "full" ? p.full : p.menu}</button>)}</div><CurrencyPicker /></div>
      <div className="sl-plans">{pr.plans.map((plan) => {
        const text = p.plans[plan.id]!, best = plan.id === "pro", year = annualPrice(plan.id, normalizeMode(plan.id, mode), false, pr);
        return (
          <article key={plan.id} className={`${best ? "best" : ""} ${all === plan.id ? "all" : ""}`}>
            <h3>{text.name}{best && <em>{p.recommended}</em>}</h3><p>{text.desc}</p>
            <div className="sl-amount"><b>{price(year)}</b> <span>{p.from}</span><small>{plan.monthly ? fill(p.plusMonth, { x: price(plan.monthly) }) : p.noMonthly}</small><i>{perDay(p.perDay, year, plan.monthly, price)}</i></div>
            <a className={best ? "btn-fire" : "btn-ghost"} href={to("/crear")}>{p.start}</a>
            <Points list={text.points.filter((x) => mode === "full" || !/landing|page d'accueil|Startseite/i.test(x) || plan.id === "esencial").map((x) => fill(x, { x: price(pr.extraBranch.setup), y: price(pr.extraBranch.monthly) }))} />
            <button type="button" className="sl-link sl-all" aria-expanded={all === plan.id} onClick={() => setAll(all === plan.id ? null : plan.id)}>{all === plan.id ? p.lessIn : p.allIn}<span className="sr-only"> · {text.name}</span></button>
          </article>
        );
      })}</div>
      <ul className="sl-calm">{p.calm.map((x) => <li key={x}><Check size={17} strokeWidth={3} aria-hidden />{x}</li>)}<li><a className="sl-link" href={to("/garantias")}>{p.guarantee} <ArrowRight size={16} aria-hidden /></a></li></ul>
      <div className="sl-addon"><div><h3>{p.arName}</h3><p>{fill(p.arText, { n: pr.arDishes })}</p></div><b>{price(pr.arSetup)} <small>{p.once}</small> + {price(pr.modules.ar.price)} <small>/ {p.month}</small></b><a className="sl-link" href={to("/menu-3d")}>{t.ar.cta} <ArrowRight size={16} /></a></div>
      <p className="sl-fine">{p.pay} {p.abroad} {fill(p.prepaid, { a: pr.discounts.semester, b: pr.discounts.year })} {converted && fill(p.approx, { x: currency })}{converted && <> <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer nofollow">Rates By Exchange Rate API</a></>}</p>
      {builder ? <Builder /> : <p className="sl-center"><a className="btn-ghost" href={`${to("/precios")}#arma-tu-plan`}>{p.build} <ArrowRight size={17} /></a></p>}
    </div></section>
  );
}
/** «Arma tu plan»: the total prints as a till receipt. */
function Builder() {
  const { t, data, price, to } = useSales(), p = t.price, pr = data.pricing;
  const [plan, setPlan] = useState<PlanId>("pro"), [mode, setMode] = useState<SiteMode>("full"), [mods, setMods] = useState<Modules>(toggleModule(NO_MODULES, "caja", true)), [extra, setExtra] = useState(1);
  const site = normalizeMode(plan, mode), q = planQuote({ plan, mode: site, modules: mods, extraBranches: extra }, pr), pack = packApplies(mods, pr) && plan !== "esencial";
  const has = (k: ModuleKey) => mods[k] && pr.modules[k].plans.includes(plan) && !pr.modules[k].soon;
  const name = (k: ModuleKey) => (k === "ar" ? p.arName : k === "pagos" ? p.payName : t.features[FEATURE[k]]!.name);
  const line = (label: string, n: number, per: string) => <div key={label}><span>{label}</span><b>{price(n)} <small>{per}</small></b></div>;
  return (
    <div className="sl-build" id="arma-tu-plan"><div>
      <h2>{p.build}</h2><p>{p.buildLead}</p>
      <div className="sl-seg wide" role="group" aria-label={p.build}>{pr.plans.map((x) => <button key={x.id} type="button" aria-pressed={plan === x.id} className={plan === x.id ? "on" : ""} onClick={() => setPlan(x.id)}>{p.plans[x.id]!.name}</button>)}</div>
      {plan !== "esencial" && <><h3>{p.site}</h3><div className="sl-seg" role="group" aria-label={p.site}>{(["full", "menu"] as const).map((m) => <button key={m} type="button" aria-pressed={site === m} className={site === m ? "on" : ""} onClick={() => setMode(m)}>{m === "full" ? p.full : p.menu}</button>)}</div>
        <h3>{p.modules}</h3><div className="sl-checks">{MODULE_KEYS.map((k) => { const m = pr.modules[k], off = m.soon || !m.plans.includes(plan); return <button key={k} type="button" disabled={off} aria-pressed={has(k)} className={has(k) ? "on" : ""} onClick={() => setMods(toggleModule(mods, k, !mods[k]))}><i>{has(k) && <Check size={15} strokeWidth={3} />}</i><span>{name(k)}</span><small>{m.soon ? t.mods.soon : `${price(m.price)} / ${p.month}`}</small></button>; })}</div>
        {(mods.cocina || mods.mesero || mods.domicilios) && !pack && <p className="sl-fine left">{p.needs}</p>}</>}
      {plan === "multi" && <div className="sl-extra"><span>{p.extra}</span><button type="button" aria-label="-" onClick={() => setExtra(Math.max(0, extra - 1))}><Minus size={16} /></button><b aria-live="polite">{extra}</b><button type="button" aria-label="+" onClick={() => setExtra(Math.min(50, extra + 1))}><Plus size={16} /></button></div>}
    </div>
      <div className="sl-ticket" aria-live="polite"><div className="paper"><h3>{p.plans[plan]!.name}</h3>
        {line(p.yearly, q.yearly, `/ ${p.year}`)}{q.monthly > 0 && line(p.monthly, q.monthly, `/ ${p.month}`)}{q.arSetup > 0 && line(p.setup, q.arSetup, p.once)}
        {pack && <p>{fill(p.pack, { x: pr.pack.name, y: price(q.saving) })}</p>}
        <div className="sum"><span>{p.today}</span><b>{price(q.today)}</b></div></div>
        <a className="btn-fire" href={to("/crear")}>{p.cta} <ArrowRight size={17} /></a></div>
    </div>
  );
}
