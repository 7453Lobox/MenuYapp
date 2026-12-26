import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, ChevronRight, QrCode, CreditCard, FileText, ChevronsUpDown } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";

import { monthName } from "@/lib/commission";
import type { Currency } from "@/lib/country";
import { cop as fmt, money } from "@/lib/money";
import { daysLeft, DEFAULT_PRICING, modulesMonthly, monthlyAmount, needsReminder, normalizeMode, planById, planLabel, type PeriodKind } from "@/lib/billing";
import { MODULE_INFO } from "@/lib/pos";
import { promoPrice } from "@/lib/promos";
import { getBilling, startPayment, confirmPayment } from "@/lib/billing.functions";
import { useBrand } from "@/lib/brand-context";
import { ACCOUNT_KEYS, ACCOUNT_LABEL, accountText, DEFAULT_PROVIDER, providerWa, type AccountKey } from "@/lib/provider";
import { PlanBuilder } from "@/components/admin/PlanBuilder";
import { BrebPay } from "@/components/admin/BrebPay";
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
const METHOD: Record<string, string> = { wompi: "Wompi", breb: "Bre-B", nequi: "Nequi", bancolombia: "Bancolombia", daviplata: "Daviplata", efectivo: "Efectivo", transferencia: "Transferencia", promocion: "Promoción" };
const STATUS: Record<string, string> = { paid: "Pagado", pending: "Pendiente", failed: "Rechazado" };

export function useBilling(enabled = true) {
  const get = useServerFn(getBilling);
  return useQuery({ queryKey: ["billing"], queryFn: () => get(), enabled });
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

/** Plan, modules and price of the restaurant. The client adds or removes what it needs. */
/** Only for restaurants with a commission agreed: every figure, month by month. */
export function CommissionCard() {
  const c = useBilling().data?.commission; if (!c) return null;
  const m = (n: number) => money(n, c.currency as Currency);
  return <section className="mt-4 space-y-4 rounded-2xl border bg-card p-5"><div><h2 className="text-xl">Comisión por platos pedidos</h2><p className="text-muted-foreground">{c.on ? `${c.text}, por los pedidos confirmados desde el ${dateEs(c.since)}. Los cancelados se descuentan.` : "Apagada. Aquí queda lo de los meses en que estuvo encendida."}</p></div>
    {(c.on || c.month.amount !== 0) && <p>Sin cerrar todavía: <b>{m(c.month.amount)}</b> · {c.month.dishes} platos en {c.month.orders} pedidos</p>}
    {c.cuts.length > 0 && <ul className="divide-y">{c.cuts.map((x) => <li key={x.id} className="flex flex-wrap justify-between gap-2 py-2"><span className="capitalize">{monthName(x.period)}</span><span>{x.dishes} platos</span><b>{m(x.amount)}</b><span>{x.status === "paid" ? "Pagado" : x.status === "waived" ? "Sin cobro" : "Pendiente"}</span></li>)}</ul>}</section>;
}
export function SubscriptionPanel({ onRenew }: { onRenew: () => void }) {
  const q = useBilling();
  if (q.isLoading) return <section className={box}>Cargando…</section>;
  if (q.isError || !q.data) return <section className={box}>No se pudo cargar tu suscripción. <button type="button" className="underline" onClick={() => void q.refetch()}>Reintentar</button></section>;
  if (!q.data.sub) return <section className={box}>No hay una suscripción registrada.</section>;
  return <PlanBuilder data={{ ...q.data, sub: q.data.sub }} onRenew={onRenew} />;
}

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
    mutationFn: (method: "wompi" | AccountKey) => start({ data: { kind, method, amount: amountFor(kind) } }),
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
  const monthly = monthlyAmount(sub.plan, Number(sub.extra_branches ?? 0), modulesMonthly(q.data?.modules, pr), pr);
  const priceFor = (k: PeriodKind) => promoPrice(k, monthly, pr, q.data?.promos ?? []);
  const amountFor = (k: PeriodKind) => priceFor(k).amount;
  const offer = (k: PeriodKind) => { const x = priceFor(k); return x.promo ? `${x.promo.name}: ${x.percent}% de descuento (antes ${fmt(x.base)})` : x.percent ? `${x.percent}% de descuento` : undefined; };
  const val = (p: any, k: SortKey) => k === "date" ? (p.paid_at ?? p.created_at) : k === "period" ? (p.period_start ?? "") : k === "amount" ? p.amount : String(p[k] ?? "");
  const list = [...(q.data?.payments ?? [])].sort((a: any, b: any) => { const x = val(a, sort.k), y = val(b, sort.k); return (x < y ? -1 : x > y ? 1 : 0) * (sort.asc ? 1 : -1); });
  const methods: { id: string; label: string; desc: string; info?: string }[] = [
    ...ACCOUNT_KEYS.filter((k) => provider.accounts[k].on).map((k) => ({ id: k, label: ACCOUNT_LABEL[k], desc: k === "breb" ? "Desde cualquier banco" : k === "bancolombia" ? "Transferencia o app" : `Desde la app de ${ACCOUNT_LABEL[k]}`, info: accountText(provider.accounts[k]) })),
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
  if (q.data?.service.state !== "active") return <section className={box}><h2 className="text-xl">Aún no tienes un plan activo</h2><p>Elige tu plan en «Suscripción». Las renovaciones y tus comprobantes aparecerán aquí.</p></section>;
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
                {LOGO[m.id] ? <img src={LOGO[m.id]!.url} alt={m.label} className="h-12 w-auto rounded-lg object-contain" /> : <span className="breb-mark" aria-hidden><QrCode size={26} /></span>}
                <span className="mt-2 text-base font-semibold">{m.label}</span>
                <span className="text-xs leading-snug text-muted-foreground">{m.desc}</span>
                {m.id === "card" && <img src={visaMc} alt="Visa y Mastercard" className="mt-1 h-5 w-auto" />}
              </button>
            ))}
          </div>
          {chosen?.id === "breb" && <BrebPay a={provider.accounts.breb} />}
          {chosen && chosen.info !== undefined && (
            <div className="tile flex flex-wrap items-center justify-between gap-3 p-3">
              <a className="underline" href={providerWa(provider)} target="_blank" rel="noopener noreferrer">{chosen.info ? "Ayuda por WhatsApp" : "Solicitar datos de pago"}</a><span className="min-w-0 [overflow-wrap:anywhere]"><b>{chosen.label}</b> · {chosen.info || "Solicita los datos por WhatsApp"} · Valor: <b>{fmt(amountFor(kind))}</b></span>
              <button className="rounded-md border px-3 py-1.5 font-semibold hover:border-primary" disabled={pay.isPending} onClick={() => pay.mutate(chosen.id as AccountKey)}>Ya pagué</button>
            </div>
          )}
          <div className="flex items-start gap-3 rounded-lg border border-[color-mix(in_oklab,var(--wa)_45%,transparent)] bg-[color-mix(in_oklab,var(--wa)_10%,transparent)] p-4">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--wa)]"><Check size={18} strokeWidth={3} className="text-white" /></span>
            <div><p className="text-base font-semibold text-[color-mix(in_oklab,var(--wa)_65%,var(--foreground))]">La activación se realiza de inmediato una vez confirmado el pago.</p>
              <p className="text-sm text-muted-foreground">Las transferencias las revisamos nosotros; los pagos con Wompi se confirman solos.</p></div>
          </div>
        </div>
      </div>
      )}

      {notice && <div className="pcard p-4"><p>El pago quedó pendiente de revisión.</p><a className="btn-wa mt-3" href={notice} target="_blank" rel="noopener noreferrer">Avisar por WhatsApp</a></div>}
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
