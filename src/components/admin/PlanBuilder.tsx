import { BrebPay } from "@/components/admin/BrebPay";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Gift, Minus, Plus, Sparkles } from "lucide-react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { allowedModes, annualPrice, daysLeft, listName, MODULE_KEYS, MODULE_NAME, modulesMonthly, monthlyAmount, normalizeMode, NO_MODULES, packApplies, planById, planFeatures, planLabel, planQuote, SITE_MODE_LABEL, toggleModule, upgradeAmount, withNeeds, type ModuleKey, type Modules, type PlanId, type SiteMode } from "@/lib/billing";
import { buy, dropModule, type BuyInput, type getBilling, type PayWith } from "@/lib/billing.functions";
import { cop } from "@/lib/money";
import { MODULE_INFO } from "@/lib/pos";
import { promoBenefit } from "@/lib/promos";
import { ACCOUNT_KEYS, ACCOUNT_LABEL, accountText, providerWa } from "@/lib/provider";
import { useBrand } from "@/lib/brand-context";
import { useTenant } from "@/lib/site-context";
import { today } from "@/lib/service";

type Billing = Awaited<ReturnType<typeof getBilling>>;
type Data = Omit<Billing, "sub"> & { sub: NonNullable<Billing["sub"]> };
type Method = PayWith;
const dateEs = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
const desc = (k: ModuleKey, d: Data) => d.pricing.modules[k].desc || MODULE_INFO.find((x) => x.key === k)?.desc || "";

/** «Suscripción»: «Arma tu plan» while there is no plan, and modules on or off once there is one. */
export function PlanBuilder({ data, onRenew }: { data: Data; onRenew: () => void }) {
  const active = data.service.state === "active", { sub, pricing: pr } = data, { name } = useBrand(), t = useTenant();
  const [changing, setChanging] = useState(false);
  const now = data.modules ?? NO_MODULES;
  const free = data.payments.find((p) => p.method === "promocion" && p.status === "paid" && (p.period_end ?? "") >= today());
  const waiting = data.payments.filter((p) => p.status === "pending" && p.method !== "wompi").slice(0, 2);
  const trialLeft = data.service.trialEnds ? daysLeft(data.service.trialEnds) : 0;
  return (
    <section className="plan-box">
      {!active && <div className="plan-trial"><Sparkles size={22} /><div><b>{data.service.state === "trial" ? (trialLeft > 0 ? `Te quedan ${trialLeft} ${trialLeft === 1 ? "día" : "días"} de prueba con todo encendido` : "Hoy termina tu prueba") : "Elige tu plan para volver a usar el panel"}</b><p>Paga solo lo que vas a usar. Tu carta, tus pedidos y tus ventas se conservan.</p></div></div>}
      {free && <p className="plan-note"><Gift size={18} /> <span><b>{free.concept}</b>: vas gratis hasta el {dateEs(free.period_end!)}.</span></p>}
      {data.promos.map((p) => <p key={p.id} className="plan-note"><Gift size={18} /> <span><b>{p.name}</b>: {promoBenefit(p)}. Hasta el {dateEs(p.to)}.</span></p>)}
      {waiting.map((p) => <p key={p.id} className="plan-note wait">Pago en revisión: {p.concept} por <b>{cop(p.amount)}</b>. Se activa apenas confirmemos la transferencia.</p>)}
      {active && !changing ? <Current data={data} now={now} onRenew={onRenew} onChange={() => setChanging(true)} />
        : <Choose data={data} now={active ? now : NO_MODULES} back={active ? () => setChanging(false) : undefined} />}
      {t.currency !== "COP" && <p className="ed-help">Precios en pesos colombianos. Desde tu país te ayudamos a pagar por <a className="underline" target="_blank" rel="noopener noreferrer" href={providerWa(data.provider, `Hola, quiero activar el plan de ${name}.`)}>WhatsApp</a>.</p>}
    </section>
  );
}

function ModuleCard({ k, on, locked, data, onToggle, tag }: { k: ModuleKey; on: boolean; locked: boolean; data: Data; onToggle: () => void; tag?: string | undefined }) {
  return (
    <button type="button" className={`plan-mod ${on ? "on" : ""}`} aria-pressed={on} disabled={locked} onClick={onToggle}>
      <span className="plan-check">{on && <Check size={15} strokeWidth={3} />}</span>
      <span><b>{MODULE_NAME[k]}</b><small>{desc(k, data)}</small><em>{tag ?? `${cop(data.pricing.modules[k].price)} / mes${k === "ar" && !data.arPaid ? ` + ${cop(data.pricing.arSetup)} una sola vez` : ""}`}</em></span>
    </button>
  );
}

function Pay({ data, amount, onPay, busy, label }: { data: Data; amount: number; onPay: (m: Method) => void; busy: boolean; label: string }) {
  const [m, setM] = useState<Method | null>(null), { name } = useBrand();
  const accounts = ACCOUNT_KEYS.filter((k) => data.provider.accounts[k].on);
  return (
    <div className="plan-pay">
      {data.wompiReady && <button type="button" className="btn-fire justify-center" disabled={busy} onClick={() => onPay("wompi")}>{busy ? "Un momento…" : `${label} · ${cop(amount)}`}</button>}
      {data.wompiReady && <small>PSE, Nequi, Bancolombia o tarjeta, con Wompi.</small>}
      {accounts.length > 0 && <div className="plan-acc"><span>{data.wompiReady ? "O paga por transferencia:" : "Paga por transferencia:"}</span>{accounts.map((k) => <button key={k} type="button" className={m === k ? "on" : ""} aria-pressed={m === k} onClick={() => setM(k)}>{ACCOUNT_LABEL[k]}</button>)}</div>}
      {m && m !== "wompi" && <div className="plan-acc-info">{m === "breb" && <BrebPay a={data.provider.accounts.breb} />}{!(m === "breb" && data.provider.accounts.breb.number) && <p>{accountText(data.provider.accounts[m]) || "Pídenos los datos por WhatsApp."}</p>}<p>Valor: <b>{cop(amount)}</b></p><button type="button" className="btn-fire sm" disabled={busy} onClick={() => onPay(m)}>Ya pagué</button></div>}
      {!data.wompiReady && !accounts.length && <a className="btn-wa justify-center" target="_blank" rel="noopener noreferrer" href={providerWa(data.provider, `Hola, quiero activar el plan de ${name} por ${cop(amount)}.`)}>Activar por WhatsApp</a>}
    </div>
  );
}

function useBuy() {
  const call = useServerFn(buy), qc = useQueryClient();
  return useMutation({
    mutationFn: (d: BuyInput) => call({ data: d }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["billing"] });
      if (!r.ok) { toast.error(r.error); return; }
      if (r.url) { window.location.href = r.url; return; }
      toast.success("Pago registrado. Avísanos por WhatsApp para activarlo más rápido.", { duration: 15_000, action: { label: "Avisar", onClick: () => window.open(r.noticeUrl, "_blank", "noopener") } });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo iniciar el pago"),
  });
}

function Current({ data, now, onRenew, onChange }: { data: Data; now: Modules; onRenew: () => void; onChange: () => void }) {
  const { sub, pricing: pr } = data, plan = planById(sub.plan, pr), mode = normalizeMode(sub.plan, sub.site_mode), left = daysLeft(sub.paid_until);
  const extra = Number(sub.extra_branches ?? 0), bonus = !!sub.landing_bonus && mode === "full";
  const [want, setWant] = useState<Modules>(now), [drop, setDrop] = useState<ModuleKey | null>(null);
  const pay = useBuy(), qc = useQueryClient(), remove = useServerFn(dropModule);
  const off = useMutation({ mutationFn: (module: ModuleKey) => remove({ data: { module } }), onSuccess: async () => { await qc.invalidateQueries(); toast.success("Módulo retirado. No se cobra en la próxima mensualidad."); }, onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo retirar") });
  const next = useMemo(() => withNeeds(Object.fromEntries(MODULE_KEYS.map((k) => [k, now[k] || want[k]])) as Modules), [now, want]);
  const added = MODULE_KEYS.filter((k) => next[k] && !now[k]), amount = upgradeAmount(now, next, left, pr, data.arPaid);
  const monthly = (m: Modules) => monthlyAmount(sub.plan, extra, modulesMonthly(m, pr), pr);
  return (
    <>
      <div className="plan-now">
        <div><small>Tu plan</small><h2>{planLabel(sub.plan, mode, pr)}</h2><p>{SITE_MODE_LABEL[mode]}{extra ? ` · ${extra + 1} sedes` : ""}{bonus ? " · Página de regalo" : ""}</p>
          <ul>{planFeatures(sub.plan, mode, pr).map((f) => <li key={f}><Check size={15} />{f}</li>)}</ul></div>
        <aside>
          <p><b>{cop(annualPrice(sub.plan, mode, bonus, pr, extra))}</b> / año</p>
          {monthly(now) > 0 && <p><b>{cop(monthly(now))}</b> / mes{packApplies(now, pr) ? ` · ${pr.pack.name}` : ""}</p>}
          <p className={left < 0 ? "text-destructive" : ""}>{left >= 0 ? `Al día hasta el ${dateEs(sub.paid_until)}` : `Venció el ${dateEs(sub.paid_until)}`}</p>
          <p className="ed-help">Cuentas del equipo: {data.cuentas} de {data.maxAccounts}</p>
          <button type="button" className="btn-fire sm" onClick={onRenew}>Renovar</button><button type="button" className="btn-ghost sm" onClick={onChange}>Cambiar de plan</button>
        </aside>
      </div>
      {sub.plan !== "esencial" && <>
        <div><h3>Enciende lo que necesites</h3><p className="ed-help">Agregas un módulo y pagas solo los días que quedan del mes. Lo quitas cuando quieras y sus datos se guardan.</p></div>
        <div className="plan-mods">
          {MODULE_KEYS.map((k) => {
            const m = pr.modules[k], sold = !m.soon && m.plans.includes(sub.plan as PlanId);
            return <ModuleCard key={k} k={k} data={data} on={next[k]} locked={!now[k] && !sold} tag={now[k] ? "Activo · tocar para quitar" : m.soon ? "Próximamente" : sold ? undefined : "No está en tu plan"} onToggle={() => (now[k] ? setDrop(k) : setWant(toggleModule(want, k, !want[k])))} />;
          })}
        </div>
        {added.length > 0 && <div className="plan-sum">
          <div><b>Agregar: {added.map((k) => MODULE_NAME[k]).join(", ")}</b><p>Hoy pagas {cop(amount)} por los {Math.max(left, 0)} días que quedan. Después, tu mensualidad pasa de {cop(monthly(now))} a {cop(monthly(next))}.</p></div>
          {left < 1 ? <button type="button" className="btn-fire" onClick={onRenew}>Primero renueva tu mensualidad</button> : <Pay data={data} amount={amount} label="Agregar" busy={pay.isPending} onPay={(method) => pay.mutate({ kind: "modules", modules: next, method, amount })} />}
        </div>}
      </>}
      <ConfirmDialog open={!!drop} title={drop ? `¿Quitar ${MODULE_NAME[drop]}?` : ""} text={drop === "caja" ? "También se apagan cocina, mesero, domicilios y facturación, que dependen de la caja. Los datos se guardan y puedes volver a encenderlos." : "Se apaga ahora mismo y no se cobra en la próxima mensualidad. Los días ya pagados no se devuelven. Los datos se guardan."} confirmLabel="Quitar" onCancel={() => setDrop(null)} onConfirm={() => { if (drop) off.mutate(drop); setDrop(null); }} />
    </>
  );
}

function Choose({ data, now, back }: { data: Data; now: Modules; back?: (() => void) | undefined }) {
  const { pricing: pr, sub } = data, pay = useBuy();
  const [plan, setPlan] = useState<PlanId>(sub.plan === "esencial" || sub.plan === "multi" ? sub.plan : "pro"), [mode, setMode] = useState<SiteMode>(normalizeMode(plan, sub.site_mode)), [modules, setModules] = useState<Modules>(now), [extra, setExtra] = useState(Number(sub.extra_branches ?? 0));
  const choice = { plan, mode: normalizeMode(plan, mode), modules, extraBranches: extra }, q = planQuote(choice, pr), amount = q.today - (data.arPaid ? q.arSetup : 0);
  const full = pr.pack.modules.every((k) => modules[k]);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-2xl">Arma tu plan</h2><p className="ed-help">El precio cambia mientras eliges.</p></div>{back && <button type="button" className="btn-ghost sm" onClick={back}>Volver a mi plan</button>}</div>
      <div className="plan-list">
        {pr.plans.filter((p) => !p.soon).map((p) => (
          <button key={p.id} type="button" className={plan === p.id ? "on" : ""} aria-pressed={plan === p.id} onClick={() => { setPlan(p.id); setMode(normalizeMode(p.id, mode)); }}>
            {p.id === "pro" && <i>Recomendado</i>}<b>{listName(p)}</b><small>{p.desc}</small><strong>{cop(p.setup + (normalizeMode(p.id, mode) === "full" ? p.landingAddon : 0))}<span> / año</span></strong>{p.monthly > 0 && <em>+ {cop(p.monthly)} / mes</em>}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">Tu web:</span>{allowedModes(plan).map((m) => <button key={m} type="button" className={`qr-seg ${choice.mode === m ? "on" : ""}`} aria-pressed={choice.mode === m} onClick={() => setMode(m)}>{m === "full" ? "Página completa + menú" : m === "menu" ? "Solo menú" : "Solo página"}</button>)}</div>
      {plan === "multi" && <div className="flex flex-wrap items-center gap-3"><span className="text-sm font-semibold">Sedes adicionales:</span><button type="button" className="ed-ico" aria-label="Quitar sede" onClick={() => setExtra(Math.max(0, extra - 1))}><Minus size={16} /></button><b>{extra}</b><button type="button" className="ed-ico" aria-label="Agregar sede" onClick={() => setExtra(Math.min(200, extra + 1))}><Plus size={16} /></button></div>}
      {plan !== "esencial" && <>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3>Módulos</h3><button type="button" className="btn-ghost sm" onClick={() => setModules((m) => ({ ...m, ...Object.fromEntries(pr.pack.modules.map((k) => [k, !full])) }))}>{full ? "Quitar" : "Elegir"} {pr.pack.name} · {cop(pr.pack.price)} / mes</button></div>
        <div className="plan-mods">{MODULE_KEYS.map((k) => { const m = pr.modules[k], sold = !m.soon && m.plans.includes(plan); return <ModuleCard key={k} k={k} data={data} on={sold && modules[k]} locked={!sold} tag={m.soon ? "Próximamente" : undefined} onToggle={() => setModules(toggleModule(modules, k, !modules[k]))} />; })}</div>
      </>}
      <div className="plan-sum">
        <div><dl>{q.lines.filter((l) => !(data.arPaid && l.per === "único")).map((l) => <div key={l.label}><dt>{l.label}</dt><dd>{cop(l.amount)}{l.per === "único" ? " una vez" : ` / ${l.per}`}</dd></div>)}</dl>
          <p className="plan-total">Hoy pagas <b>{cop(amount)}</b></p><p className="ed-help">Incluye el año del plan{q.monthly ? " y el primer mes" : ""}. {q.monthly ? `Después, ${cop(q.monthly)} al mes.` : "Sin mensualidad."}{q.saving ? ` Con el paquete ahorras ${cop(q.saving)} al mes.` : ""}</p></div>
        <Pay data={data} amount={amount} label="Pagar" busy={pay.isPending} onPay={(method) => pay.mutate({ kind: "plan", plan, mode: choice.mode, extraBranches: extra, modules, method, amount })} />
      </div>
    </>
  );
}
