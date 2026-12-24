import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, Check, CheckCircle2, ChevronRight, CreditCard, FileDown, FileText, Sparkles, ChevronsUpDown, Gift } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";

import { cop as fmt } from "@/lib/money";
import { annualPrice, daysLeft, DEFAULT_PRICING, listName, listPrice, modulesMonthly, monthlyAmount, needsReminder, normalizeMode, packApplies, planById, planFeatures, planLabel, SITE_MODE_LABEL, type PeriodKind } from "@/lib/billing";
import { MODULE_INFO } from "@/lib/pos";
import { promoBenefit, promoPrice } from "@/lib/promos";
import { today } from "@/lib/service";
import { getBilling, startPayment, confirmPayment } from "@/lib/billing.functions";
import { useBrand } from "@/lib/brand-context";
import { ACCOUNT_KEYS, ACCOUNT_LABEL, accountText, DEFAULT_PROVIDER, providerWa, type AccountKey } from "@/lib/provider";
import nequiLogo from "@/assets/pay-nequi.png";
import bancoLogo from "@/assets/pay-bancolombia.png";
import daviLogo from "@/assets/pay-daviplata.png";
import pseLogo from "@/assets/pay-pse.png";
import cardLogo from "@/assets/pay-card.png";
import visaMc from "@/assets/pay-visa-mc.png";

const box = "rounded-b-2xl rounded-tr-2xl border bg-card p-5 space-y-5";
const card = "rounded-2xl border bg-[var(--card2)] p-5";
const head = { fontFamily: "var(--font-head)" } as const;
const dateEs = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
const METHOD: Record<string, string> = { wompi: "Wompi", nequi: "Nequi", bancolombia: "Bancolombia", daviplata: "Daviplata", efectivo: "Efectivo", transferencia: "Transferencia", promocion: "Promoción" };
const STATUS: Record<string, string> = { paid: "Pagado", pending: "Pendiente", failed: "Rechazado" };

function useBilling() {
  const get = useServerFn(getBilling);
  return useQuery({ queryKey: ["billing"], queryFn: () => get() });
}

const LIMIT: Record<string, { cuentas: number; sedes: number }> = { esencial: { cuentas: 0, sedes: 1 }, pro: { cuentas: 4, sedes: 1 }, multi: { cuentas: 4, sedes: 99 }, ar: { cuentas: 0, sedes: 1 } };
const pc = "rounded-xl border border-[color-mix(in_oklab,var(--foreground)_14%,transparent)] bg-[color-mix(in_oklab,var(--background)_82%,transparent)]";
const pill = "w-full rounded-full bg-primary py-3 text-base font-bold text-primary-foreground shadow-[0_8px_20px_-10px_var(--primary)] transition hover:brightness-110 disabled:opacity-50";

function Bar({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = max > 0 ? Math.min(100, (used / max) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-sm"><span>{label}</span><span>{used} / {max >= 99 ? "ilimitadas" : max}</span></div>
      <div className="mt-1.5 h-1.5 rounded-full bg-[color-mix(in_oklab,var(--foreground)_12%,transparent)]"><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function SubscriptionPanel({ onRenew }: { onRenew?: () => void }) {
  const { name: brandName } = useBrand();
  const q = useBilling();
  const sub = q.data?.sub;
  if (q.isLoading) return <section className={box}>Cargando…</section>;
  if (q.isError) return <section className={box}>No se pudieron cargar los pagos. <button onClick={() => q.refetch()}>Reintentar</button></section>;
  if (!sub) return <section className={box}>No hay una suscripción registrada.</section>;
  const pr = q.data?.pricing ?? DEFAULT_PRICING, provider = q.data?.provider ?? DEFAULT_PROVIDER;
  const plan = planById(sub.plan, pr), left = daysLeft(sub.paid_until), lim = LIMIT[plan.id]!;
  const maxAccounts = plan.id === "esencial" ? 0 : (q.data?.maxAccounts ?? lim.cuentas);
  const mods = q.data?.modules, pack = packApplies(mods, pr);
  const mode = normalizeMode(sub.plan, sub.site_mode), bonus = !!sub.landing_bonus && mode === "full";
  const features = planFeatures(sub.plan, mode, pr);
  const ask = (name: string) => window.open(providerWa(provider, `Hola, quiero cambiar el plan de ${brandName} a ${name}.`), "_blank");
  const options = pr.plans.filter((p) => !p.soon);
  const ar = pr.plans.find((p) => p.soon);
  const free = q.data?.payments.find((p) => p.method === "promocion" && p.status === "paid" && (p.period_end ?? "") >= today());
  return (
    <section className="space-y-4 rounded-b-2xl rounded-tr-2xl border bg-card/40 p-3 sm:p-4">
      <div className="flex items-start justify-between gap-3 px-2 pt-1">
        <div><h2 className="text-3xl text-[var(--amber)]">Mi suscripción</h2><p className="text-muted-foreground">Gestiona el plan de tu restaurante</p></div>
        <div className="text-right"><p className="text-sm">Renueva en</p><p className="text-2xl font-bold text-[var(--amber)]" style={head}>{Math.max(left, 0)} días</p></div>
      </div>
      {(free || !!q.data?.promos.length) && <div className={`${pc} grid gap-3 p-5`}>
        {free && <p className="flex items-start gap-3"><Gift size={20} className="mt-0.5 shrink-0 text-[var(--amber)]" /><span className="min-w-0"><b>{free.concept}</b><br /><span className="text-sm">Promoción aplicada: vas gratis hasta el {dateEs(free.period_end!)}.</span></span></p>}
        {q.data?.promos.map((p) => <p key={p.id} className="flex items-start gap-3"><Gift size={20} className="mt-0.5 shrink-0 text-[var(--amber)]" /><span className="min-w-0"><b>{p.name}</b><br /><span className="text-sm">{promoBenefit(p)}. Disponible hasta el {dateEs(p.to)}. {p.kind === "percent" ? "Se aplica al pagar, si supera el descuento del período." : <a className="font-semibold underline" href={providerWa(provider, `Hola, quiero activar la promoción «${p.name}» de ${brandName}.`)} target="_blank" rel="noopener noreferrer">Activarla por WhatsApp</a>}</span></span></p>)}
      </div>}
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className={`${pc} flex flex-wrap justify-between gap-4 p-5`}>
          <div>
            <p className="text-sm text-muted-foreground">Plan actual</p>
            <h3 className="text-2xl normal-case tracking-normal">{planLabel(sub.plan, mode, pr)}</h3>
            <p className="text-sm">{plan.desc}</p>
            <p className="mt-1 text-sm">Modalidad: <b>{SITE_MODE_LABEL[mode]}</b></p>
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="inline-block rounded-md bg-[oklch(0.5_0.13_150)] px-2.5 py-0.5 text-sm font-semibold text-white">{left >= 0 ? "Activo" : "Vencido"}</span>
              {bonus && <span className="inline-block rounded-md bg-[var(--gold)] px-2.5 py-0.5 text-sm font-semibold text-[#141110]">Landing de regalo</span>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm uppercase text-muted-foreground">Plan</p>
            <p><span className="text-3xl font-bold text-[var(--amber)]" style={head}>{fmt(annualPrice(sub.plan, mode, bonus, pr))}</span> <span className="text-sm">/ año</span></p>
            {bonus && <p className="text-sm text-muted-foreground line-through">{fmt(annualPrice(sub.plan, mode, false, pr))} / año</p>}
            {plan.monthly > 0 && <p className="text-sm font-semibold">+ {fmt(plan.monthly)} / mes servidor y mantenimiento</p>}
            {modulesMonthly(mods, pr) > 0 && <p className="text-sm font-semibold">+ {fmt(modulesMonthly(mods, pr))} / mes módulos: {[...(pack ? [`${pr.pack.name} ${fmt(pr.pack.price)}`] : []), ...MODULE_INFO.filter((m) => mods?.[m.key] && !(pack && pr.pack.modules.includes(m.key))).map((m) => `${m.name} ${fmt(pr.modules[m.key].price)}`)].join(" · ")}</p>}
          </div>
        </div>
        <div className={`${pc} space-y-3 p-5`}>
          <p className="text-sm text-muted-foreground">Consumo del plan</p>
          <Bar label="Cuentas" used={q.data?.cuentas ?? 0} max={maxAccounts} />
          <Bar label="Platos en la carta" used={MENU.reduce((n, c) => n + c.items.length, 0)} max={MENU.reduce((n, c) => n + c.items.length, 0)} />
          <Bar label="Sedes" used={1} max={lim.sedes} />
        </div>
      </div>
      <div className={`${pc} p-5`}>
        <h3 className="text-xl normal-case tracking-normal">Incluido en tu plan</h3>
        <p className="mb-3 text-sm text-muted-foreground">{features.length} funciones activas en tu restaurante</p>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => <div key={f} className="flex items-center gap-2 rounded-md border border-[color-mix(in_oklab,var(--foreground)_16%,transparent)] px-3 py-2"><Check size={16} className="shrink-0 text-primary" />{f}</div>)}
        </div>
      </div>
      <div className={`${pc} px-5 py-4`}>
        <h3 className="text-xl normal-case tracking-normal">Cambiar de plan</h3>
        <p className="text-sm text-muted-foreground">Elige el plan que mejor se adapte a tu restaurante. Alojado en el servidor de {provider.name}.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {options.map((p) => {
          const on = p.id === plan.id;
          const higher = pr.plans.findIndex((x) => x.id === p.id) > pr.plans.findIndex((x) => x.id === plan.id);
          return (
            <div key={p.id} className={`${pc} flex flex-col p-6 ${on ? "border-2 border-primary shadow-[0_0_30px_-12px_var(--primary)]" : ""}`}>
              {on && <span className="mb-2 self-start rounded-md bg-primary/20 px-2.5 py-0.5 text-sm font-semibold text-[var(--amber)]">Plan actual</span>}
              <h3 className="text-2xl normal-case tracking-normal">{listName(p)}</h3>
              <p className="mt-3"><span className="text-3xl font-bold text-[var(--amber)] sm:text-4xl" style={head}>{fmt(listPrice(p))}</span> <span>/ año</span></p>
              <p className="mb-4 mt-1 text-sm font-semibold text-muted-foreground">{p.note}</p>
              <ul className="mb-6 flex-1 space-y-2">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-primary" />{f}</li>)}
              </ul>
              <button className={pill} onClick={() => on ? onRenew?.() : ask(listName(p))}>{on ? "Renovar" : higher ? "Actualizar" : "Elegir plan"}</button>
            </div>
          );
        })}
      </div>
      {ar && <p className="flex items-center gap-2 px-2 text-sm text-muted-foreground"><Sparkles size={16} className="text-[var(--amber)]" />{ar.name}: Próximamente.</p>}
    </section>
  );
}

async function invoicePdf(p: any, planName: string, client: string, provider: string) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  doc.setFontSize(20); doc.text("Comprobante de suscripción", 20, 25);
  doc.setFontSize(11);
  const rows: [string, string][] = [
    ["Comprobante N°", String(p.invoice_no).padStart(5, "0")],
    ["Fecha", dateEs(p.paid_at ?? p.created_at)],
    ["Cliente", client],
    ["Proveedor", provider],
    ["Plan", planName],
    ["Concepto", p.concept],
    ["Método", METHOD[p.method] ?? p.method],
    ["Referencia", p.reference],
    ["Estado", STATUS[p.status] ?? p.status],
  ];
  rows.forEach(([k, v], i) => { doc.text(`${k}:`, 20, 45 + i * 9); doc.text(v, 70, 45 + i * 9); });
  doc.setFontSize(16); doc.text(`Total: ${fmt(p.amount)} COP`, 20, 140);
  doc.setFontSize(9); doc.text("Comprobante interno. No constituye factura electrónica tributaria.", 20, 155);
  doc.save(`comprobante-${String(p.invoice_no).padStart(5, "0")}.pdf`);
}

const short = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }).replace(".", "");
const LOGO: Record<string, { url: string }> = { nequi: {url:nequiLogo}, bancolombia: {url:bancoLogo}, daviplata: {url:daviLogo}, pse: {url:pseLogo}, card: {url:cardLogo}, wompi: {url:cardLogo} };
const shortDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }).replace(/\./g, "").replace(/ de /g, " ");
const shortNoYear = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "short" }).replace(/\./g, "").replace(/ de /g, " ");
type SortKey = "date" | "concept" | "period" | "method" | "reference" | "amount";

export function PaymentsPanel() {
  const { name: brandName } = useBrand();
  const q = useBilling();
  const qc = useQueryClient();
  const start = useServerFn(startPayment);
  const confirm = useServerFn(confirmPayment);
  const [notice, setNotice] = useState<string | null>(null);
  const confirmation = useMutation({mutationFn:(reference:string)=>confirm({data:{reference}}),onSuccess:()=>{qc.invalidateQueries({queryKey:["billing"]});toast.success("Pago confirmado");},onError:(e)=>toast.error(e.message)});
  const [kind, setKind] = useState<PeriodKind>("month");
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<{ k: SortKey; asc: boolean }>({ k: "date", asc: false });
  const pay = useMutation({
    mutationFn: (method: "wompi" | AccountKey) => start({ data: { kind, method, origin: window.location.origin, amount: amountFor(kind) } }),
    onSuccess: (r) => {
      if (!r.ok) { toast.error(r.error); if ("changed" in r) void qc.invalidateQueries({ queryKey: ["billing"] }); return; }
      qc.invalidateQueries({ queryKey: ["billing"] });
      if (r.url) window.location.href = r.url;
      else { setOpen(null); setNotice(r.noticeUrl); toast.success("Pago registrado. Se activará apenas confirmemos la transferencia."); }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo iniciar el pago"),
  });
  const sub = q.data?.sub;
  if (q.isLoading) return <section className={box}>Cargando…</section>;
  if (q.isError) return <section className={box}>No se pudieron cargar los pagos. <button onClick={() => q.refetch()}>Reintentar</button></section>;
  if (!sub) return <section className={box}>No hay una suscripción registrada.</section>;
  const pr = q.data?.pricing ?? DEFAULT_PRICING, provider = q.data?.provider ?? DEFAULT_PROVIDER;
  const plan = planById(sub.plan, pr);
  const label = planLabel(sub.plan, normalizeMode(sub.plan, sub.site_mode), pr);
  const left = daysLeft(sub.paid_until);
  const monthly = monthlyAmount(sub.plan, 0, modulesMonthly(q.data?.modules, pr), pr);
  const priceFor = (k: PeriodKind) => promoPrice(k, monthly, pr, q.data?.promos ?? []);
  const amountFor = (k: PeriodKind) => priceFor(k).amount;
  const offer = (k: PeriodKind) => { const x = priceFor(k); return x.promo ? `${x.promo.name}: ${x.percent}% de descuento (antes ${fmt(x.base)})` : x.percent ? `${x.percent}% de descuento` : undefined; };
  const val = (p: any, k: SortKey) => k === "date" ? (p.paid_at ?? p.created_at) : k === "period" ? (p.period_start ?? "") : k === "amount" ? p.amount : String(p[k] ?? "");
  const list = [...(q.data?.payments ?? [])].sort((a: any, b: any) => { const x = val(a, sort.k), y = val(b, sort.k); return (x < y ? -1 : x > y ? 1 : 0) * (sort.asc ? 1 : -1); });
  const methods: { id: string; label: string; desc: string; info?: string }[] = [
    ...ACCOUNT_KEYS.filter((k) => provider.accounts[k].on).map((k) => ({ id: k, label: ACCOUNT_LABEL[k], desc: k === "bancolombia" ? "Transferencia o app" : `Desde la app de ${ACCOUNT_LABEL[k]}`, info: accountText(provider.accounts[k]) })),
    { id: "pse", label: "PSE", desc: "Débito desde tu banco" },
    { id: "card", label: "Tarjeta", desc: "Crédito o débito" },
  ];
  const chosen = methods.find((m) => m.id === open);
  const Option = ({ k, title, price, sub: s }: { k: PeriodKind; title: string; price: number; sub?: string | undefined }) => {
    const on = kind === k;
    return (
      <button onClick={() => setKind(k)} aria-pressed={on}
        className={`flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left ${on ? "border-primary bg-primary/15" : "border-[color-mix(in_oklab,var(--foreground)_16%,transparent)]"}`}>
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? "border-primary" : "border-muted-foreground"}`}>{on && <span className="h-3 w-3 rounded-full bg-primary" />}</span>
        <span className="min-w-0 flex-1"><span className="block text-base font-semibold">{title}</span>{s && <span className="block text-sm text-muted-foreground">{s}</span>}</span>
        <span className={`shrink-0 whitespace-nowrap text-xl font-bold ${on ? "text-foreground" : "text-muted-foreground"}`} style={head}>{fmt(price)}</span>
      </button>
    );
  };
  const cols: [SortKey, string][] = [["date", "Fecha"], ["concept", "Concepto"], ["period", "Periodo"], ["method", "Método"], ["reference", "Referencia"], ["amount", "Monto"]];
  return (
    <section className="payx space-y-4 rounded-b-2xl rounded-tr-2xl border bg-card/40 p-3 sm:p-4">
      {monthly === 0 ? <div className="pcard p-5">Tu plan {label} es de pago único anual; vence el {shortDate(sub.cycle_end)}.</div> : (
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="pcard min-w-0 space-y-5 p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl">Plan {label}</h2>
                <span className={`rounded-md px-2.5 py-0.5 text-sm font-semibold text-white ${left >= 0 ? "bg-[oklch(0.5_0.13_150)]" : "bg-destructive"}`}>{left >= 0 ? "Activo" : "Vencido"}</span>
              </div>
              <p className="mt-1 text-base text-muted-foreground">Vence el {shortDate(sub.paid_until)}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-4xl font-bold leading-none text-primary sm:text-5xl" style={head}>{Math.max(left, 0)}</span>
              <span className="text-sm leading-tight text-muted-foreground">días<br />restantes</span>
            </div>
          </div>
          {needsReminder(sub.paid_until, undefined, pr) && (
            <div className="flex items-center gap-3 rounded-lg border border-[color-mix(in_oklab,var(--gold)_55%,transparent)] bg-[color-mix(in_oklab,var(--gold)_14%,transparent)] px-4 py-3 text-sm font-semibold text-[var(--amber)] sm:text-base">
              <AlertTriangle size={22} className="shrink-0" />
              {left >= 0 ? `Tu mensualidad vence en ${left} día${left === 1 ? "" : "s"}. Renueva para no perder el acceso.` : "Tu mensualidad está vencida. Renueva para no perder el acceso."}
            </div>
          )}
          <div className="grid gap-2">
            <Option k="month" title="1 mes" price={amountFor("month")} sub={offer("month")} />
            <Option k="semester" title="6 meses" price={amountFor("semester")} sub={offer("semester")} />
            <Option k="year" title="12 meses" price={amountFor("year")} sub={offer("year")} />
          </div>
          {modulesMonthly(q.data?.modules, pr) > 0 && <p className="text-sm text-muted-foreground">Incluye {fmt(plan.monthly)} del plan + {fmt(modulesMonthly(q.data?.modules, pr))} de módulos ({MODULE_INFO.filter((m) => q.data?.modules?.[m.key]).map((m) => m.name).join(", ")}).</p>}
          <button className="flex w-full items-center justify-between rounded-xl bg-primary px-4 py-3.5 text-base font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-60 sm:px-6 sm:text-lg" disabled={pay.isPending || !q.data?.wompiReady} onClick={() => pay.mutate("wompi")}>
            <span className="mx-auto flex items-center gap-3"><CreditCard size={22} className="shrink-0" />{q.data?.wompiReady ? "Pagar con Wompi" : "Wompi pendiente de activación"}</span><ChevronRight size={22} />
          </button>
        </div>

        <div className="pcard min-w-0 space-y-5 p-4 sm:p-6">
          <div>
            <h2 className="text-xl">Otros métodos de pago</h2>
            <p className="text-base text-muted-foreground">También puedes pagar a través de:</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {methods.map((m) => (
              <button key={m.id} disabled={pay.isPending || ((m.id === "pse" || m.id === "card") && !q.data?.wompiReady)} onClick={() => (m.id === "pse" || m.id === "card") ? pay.mutate("wompi") : setOpen(open === m.id ? null : m.id)}
                className={`tile flex flex-col items-center px-2 pb-4 pt-4 text-center transition hover:border-primary ${open === m.id ? "border-primary" : ""}`}>
                <img src={LOGO[m.id]!.url} alt={m.label} className="h-12 w-auto rounded-lg object-contain" />
                <span className="mt-2 text-base font-semibold">{m.label}</span>
                <span className="text-xs leading-snug text-muted-foreground">{m.desc}</span>
                {m.id === "card" && <img src={visaMc} alt="Visa y Mastercard" className="mt-1 h-5 w-auto" />}
              </button>
            ))}
          </div>
          {chosen && chosen.info !== undefined && (
            <div className="tile flex flex-wrap items-center justify-between gap-3 p-3">
              <a className="underline" href={providerWa(provider)} target="_blank" rel="noopener noreferrer">{chosen.info ? "Ayuda por WhatsApp" : "Solicitar datos de pago"}</a><span className="min-w-0 [overflow-wrap:anywhere]"><b>{chosen.label}</b> · {chosen.info || "Solicita los datos por WhatsApp"} · Valor: <b>{fmt(amountFor(kind))}</b></span>
              <button className="rounded-md border px-3 py-1.5 font-semibold hover:border-primary" disabled={pay.isPending} onClick={() => pay.mutate(chosen.id as AccountKey)}>Ya pagué</button>
            </div>
          )}
          <div className="flex items-start gap-3 rounded-lg border border-[color-mix(in_oklab,var(--wa)_45%,transparent)] bg-[color-mix(in_oklab,var(--wa)_10%,transparent)] p-4">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--wa)]"><Check size={18} strokeWidth={3} className="text-white" /></span>
            <div><p className="text-base font-semibold text-[color-mix(in_oklab,var(--wa)_65%,var(--foreground))]">La activación se realiza de inmediato una vez confirmado el pago.</p>
              <p className="text-sm text-muted-foreground">Los pagos manuales se revisan por el desarrollador. Wompi confirma automáticamente cuando esté activado.</p></div>
          </div>
        </div>
      </div>
      )}

      {notice && <div className="pcard p-4"><p>El pago quedó pendiente de revisión.</p><a className="btn-wa mt-3" href={notice} target="_blank" rel="noopener noreferrer">Avisar al desarrollador por WhatsApp</a></div>}
      <div className="pcard min-w-0 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-3 text-xl"><FileText size={24} strokeWidth={1.5} className="shrink-0 text-[var(--amber)]" />Historial de pagos</h2>
          <span className="text-sm text-muted-foreground">{list.length} registro{list.length === 1 ? "" : "s"}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm sm:text-base">
            <thead className="bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] text-left text-xs uppercase tracking-wider text-muted-foreground"><tr>
              {cols.map(([k, h]) => (
                <th key={k} className="px-4 py-3 font-medium"><button className="inline-flex items-center gap-1.5 uppercase" onClick={() => setSort({ k, asc: sort.k === k ? !sort.asc : true })}>{h}<ChevronsUpDown size={15} className={sort.k === k ? "text-primary" : ""} /></button></th>))}
              <th className="px-4 py-3 font-medium">Comprobante</th>
            </tr></thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={7} className="p-5 text-center text-muted-foreground">Aún no hay pagos registrados.</td></tr>}
              {list.map((p: any) => (
                <tr key={p.id} className="border-t border-[color-mix(in_oklab,var(--foreground)_10%,transparent)]">
                  <td className="px-4 py-3">{shortDate(p.paid_at ?? p.created_at)}</td>
                  <td className="px-4 py-3">{p.concept}</td>
                  <td className="px-4 py-3">{p.period_start && p.period_end ? `${shortNoYear(p.period_start)} – ${shortDate(p.period_end)}` : "—"}</td>
                  <td className="px-4 py-3"><span className="flex items-center gap-3">{LOGO[p.method] && <img src={LOGO[p.method]!.url} alt="" className="h-7 w-7 rounded-full object-cover" />}{METHOD[p.method] ?? p.method}</span></td>
                  <td className="px-4 py-3">{p.reference}</td>
                  <td className="px-4 py-3 font-semibold">{fmt(p.amount)}</td>
                  <td className="px-4 py-3">
                    {p.status === "paid"
                      ? <button className="inline-flex items-center gap-2 rounded-md border border-[color-mix(in_oklab,var(--foreground)_25%,transparent)] px-3 py-1.5 text-sm transition hover:border-primary" onClick={() => invoicePdf(p, label, brandName, provider.name)}><FileText size={16} strokeWidth={1.5} />Descargar PDF</button>
                      : <span className="flex flex-col gap-2 text-muted-foreground">En revisión{q.data?.developer && p.method !== "wompi" && <button disabled={confirmation.isPending} className="btn-ghost text-sm" onClick={() => confirmation.mutate(p.reference)}>Confirmar transferencia</button>}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
