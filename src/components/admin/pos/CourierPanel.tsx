import { fullPhone } from "@/lib/country";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, Bike, CheckCircle2, MapPin, MessageCircle, Phone, Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBrand } from "@/lib/brand-context";
import { fmt, local } from "@/lib/money";
import { CART_TO_METHOD, PAY_LABEL, payMethods, type PaymentInput, type PayMethod } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import { ChargeDialog } from "./ChargeDialog";
import { BACKUP, Pill, ago, beep, clock, useNewIds, usePosCall, useStaffLive, useTick } from "./shared";

const KEY = ["pos-courier"] as const;

/** Rider's phone view: assigned deliveries, how much to collect, and "Entregado". */
export function CourierPanel() {
  useTick(20_000);
  const call = usePosCall();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: KEY,
    queryFn: async () => { const r = await call({ action: "courierMine" }); if (r?.kind !== "courier") throw new Error("Sin datos"); return r; },
    refetchInterval: BACKUP,
  });
  useStaffLive({ orders: [KEY] });
  const { city, region } = useBrand();
  const maps = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([address, city, region].filter(Boolean).join(", "))}`;
  const [changing, setChanging] = useState<PosOrder | null>(null);
  const [collecting, setCollecting] = useState<PosOrder | null>(null);
  const [method, setMethod] = useState<PayMethod>("efectivo");
  // "Cobrar": the rider confirms the customer paid; only then «Entregado» appears.
  const collectM = useMutation({
    mutationFn: async (v: { o: PosOrder; method: PayMethod | null; payments: PaymentInput[] | null }) => call({ action: "collect", id: v.o.id, method: v.method, payments: v.payments }),
    onSuccess: (_r, v) => { setCollecting(null); setChanging(null); toast.success(`Cobro de #${v.o.code} confirmado`); },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const deliver = useMutation({
    mutationFn: async (v: { o: PosOrder; payments: PaymentInput[] | null }) => call({ action: "deliver", id: v.o.id, payments: v.payments }),
    onSuccess: (_r, v) => { setChanging(null); toast.success(`#${v.o.code} entregado`); },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const leave = useMutation({
    mutationFn: async (o: PosOrder) => call({ action: "leave", id: o.id }),
    onSuccess: (_r, o) => toast.success(`#${o.code} en camino. El cliente ya lo ve`),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const orders = q.data?.orders ?? [];
  const pending = orders.filter((o) => !o.deliveredAt);
  const done = orders.filter((o) => o.deliveredAt);
  useNewIds(pending.map((o) => o.id), () => beep(2));

  if (q.isLoading) return <section className="pos-wrap"><p className="py-10 text-center text-muted-foreground">Cargando tus entregas…</p></section>;
  if (q.isError) return <section className="pos-wrap"><p className="py-10 text-center text-destructive">{q.error instanceof Error ? q.error.message : "No se pudo cargar."}</p></section>;

  const collect = (o: PosOrder) => {
    const r = o.receipt && !o.receipt.voided ? o.receipt : null;
    return r ? r.payments.filter((p) => p.byCourier).reduce((s, p) => s + p.amount, 0) : o.online ? 0 : o.subtotal + o.tip;
  };
  return (
    <section className="pos-wrap space-y-4">
      <div className="pos-card pos-session">
        <div className="pos-stat"><small>Por entregar</small><b>{pending.length}</b><span>domicilios asignados</span></div>
        <div className="pos-stat"><small>Efectivo para entregar en caja</small><b>{fmt(q.data?.pendingCash ?? 0)}</b><span>se liquida al volver</span></div>
      </div>
      {pending.length === 0 && <p className="pos-empty">No tienes domicilios pendientes. Cuando la caja te asigne uno, aparecerá aquí.</p>}
      {pending.map((o) => {
        const r = o.receipt && !o.receipt.voided ? o.receipt : null;
        const amount = collect(o);
        return (
          <article key={o.id} className="pos-card courier-card">
            <header><b className="pos-code-big">#{o.code}</b><span>{o.dispatchedAt ? `Salió ${clock(o.dispatchedAt)} · ${ago(o.dispatchedAt)}` : o.kitchen === "done" ? "Listo para recoger" : "La cocina lo está preparando"}</span></header>
            <h4>{o.customerName}</h4>
            <p className="courier-address">{o.address}</p>
            {o.notes && <p className="text-sm text-muted-foreground">Notas: {o.notes}</p>}
            <div className="courier-links">
              <a className="pos-btn" href={maps(o.address)} target="_blank" rel="noopener noreferrer"><MapPin size={14} /> Mapa</a>
              <a className="pos-btn" href={`tel:${o.phone}`}><Phone size={14} /> Llamar</a>
              <a className="pos-btn" href={`https://wa.me/${fullPhone(o.phone, local().country)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} /> WhatsApp</a>
            </div>
            <div className="courier-pay">
              {amount === 0 ? <Pill tone="green">{r ? "Pagado" : "Pagó en línea"} · no cobrar</Pill> : <><span>Cobrar</span><b>{fmt(amount)}</b></>}
              {r && <small>{r.payments.map((p) => `${PAY_LABEL[p.method]} ${fmt(p.amount)}`).join(" + ")}</small>}
              {!r && <small>Aún sin comprobante · pago elegido: {o.payment}{o.cashWith ? ` (paga con ${o.cashWith})` : ""}</small>}
            </div>
            <div className="courier-actions">
              {!o.dispatchedAt && o.kitchen === "done" && <button className="courier-act collect" disabled={leave.isPending} onClick={() => leave.mutate(o)}><Bike size={17} /> Salgo a entregarlo</button>}
              {amount > 0 && !o.collected
                ? <button className="courier-act collect" disabled={collectM.isPending} onClick={() => { setMethod(CART_TO_METHOD[o.payment] ?? "efectivo"); setCollecting(o); }}><Banknote size={17} /> Cobrar {fmt(amount)}</button>
                : <button className="courier-act deliver" disabled={deliver.isPending} onClick={() => deliver.mutate({ o, payments: null })}><CheckCircle2 size={17} /> Entregado</button>}
              {r && !o.collected && <button className="courier-act" onClick={() => setChanging(o)}><Wallet size={16} /> Pagó diferente</button>}
            </div>
            {o.collected && <p className="text-xs text-[var(--wa)]">Cobrado: {PAY_LABEL[o.collected.method]} {fmt(o.collected.amount)} · {clock(o.collected.at)}</p>}
          </article>
        );
      })}
      {done.length > 0 && (
        <div>
          <h3 className="pos-h">Entregados hoy <span>{done.length}</span></h3>
          <div className="pos-list">{done.map((o) => (
            <div key={o.id} className="pos-closed"><b>#{o.code}</b><span>{o.customerName}</span><Pill tone="green">{clock(o.deliveredAt)}</Pill><b>{fmt(o.subtotal + o.tip)}</b></div>
          ))}</div>
        </div>
      )}
      <Dialog open={!!collecting} onOpenChange={(v) => { if (!v && !collectM.isPending) setCollecting(null); }}>
        <DialogContent className="bg-card sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-[var(--amber)]">Cobrar #{collecting?.code}</DialogTitle>
            <DialogDescription>Confirma que recibiste el pago de {collecting?.customerName}.</DialogDescription>
          </DialogHeader>
          {collecting && (() => {
            const r = collecting.receipt && !collecting.receipt.voided ? collecting.receipt : null;
            return <div className="space-y-3">
              <p className="text-center text-3xl font-bold">{fmt(collect(collecting))}</p>
              {r ? <p className="text-center text-sm text-muted-foreground">{r.payments.filter((p) => p.byCourier).map((p) => PAY_LABEL[p.method]).join(" + ") || "Efectivo"}</p> : (
                <label className="block text-sm">¿Cómo pagó?
                  <select className="adm-field mt-1" value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                    {payMethods().map((m) => <option key={m} value={m}>{PAY_LABEL[m]}</option>)}
                  </select>
                </label>
              )}
              <button className="btn-fire w-full" disabled={collectM.isPending} onClick={() => collectM.mutate({ o: collecting, method: r ? null : method, payments: null })}>Sí, cobré {fmt(collect(collecting))}</button>
              {r && <button className="pos-btn w-full justify-center" onClick={() => { setChanging(collecting); setCollecting(null); }}><Wallet size={14} /> Pagó de otra forma</button>}
            </div>;
          })()}
        </DialogContent>
      </Dialog>
      <ChargeDialog order={changing} open={!!changing} onClose={() => setChanging(null)} busy={deliver.isPending} tipOptions={[]} courierAllowed={false}
        title="¿Cómo pagó?" fixedTotal={changing?.receipt?.total ?? 0}
        onCharge={(_tip, payments) => changing && collectM.mutate({ o: changing, method: null, payments })} />
    </section>
  );
}
