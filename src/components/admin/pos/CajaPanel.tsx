import { fullPhone } from "@/lib/country";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Armchair, Bike, CheckCircle2, ChefHat, ChevronDown, Lock, MessageCircle, Phone, Printer, Receipt, RotateCcw, Unlock, Wallet, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MoneyInput } from "@/components/admin/MoneyInput";
import { fmt, local } from "@/lib/money";
import { choiceLines } from "@/lib/menu";
import { PAY_LABEL, PAY_METHODS, type PaymentInput } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import { canVoid, type TeamRole } from "@/lib/team-rules";
import { closeTicket, comandaTicket, dispatchTicket, receiptNo, receiptTicket, settlementTicket, type Ticket } from "@/lib/tickets";
import { printInBrowser, printTicket, loadPrinters, type PrinterRole } from "@/lib/printing";
import { ChargeDialog } from "./ChargeDialog";
import { TabsSection } from "./TabsSection";
import { KitchenAlerts, PendingLogDialog, SettleDialog, TipsDetail } from "./CajaExtras";
import { EInvoicePill, EInvoiceQueue } from "./EInvoiceQueue";
import type { EInvoiceCustomer } from "@/lib/einvoice";
import { Pill, ago, beep, clock, deliveryText, BACKUP, kitchenLabel, minutesSince, useNewIds, usePosCall, usePosSettings, useStaffLive, useTick } from "./shared";

const QUEUE_KEY = ["pos-queue"] as const;

/** Sends a ticket to its printer; if the connector fails, falls back to the browser print window. */
async function doPrint(role: PrinterRole, ticket: Ticket, opts: { copies?: number } = {}) {
  try { await printTicket(role, ticket, opts); }
  catch (e) {
    toast.error(`No se pudo imprimir en la impresora: ${e instanceof Error ? e.message : "error"}. Se abre la impresión del navegador.`);
    printInBrowser([ticket], loadPrinters().width[role]);
  }
}

export function CajaPanel({ role }: { role: TeamRole }) {
  const orderPrefix = usePosSettings().data?.orderPrefix ?? "MY";
  useTick(15_000);
  const call = usePosCall();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: QUEUE_KEY,
    queryFn: async () => { const r = await call({ action: "queue" }); if (r?.kind !== "queue") throw new Error("Sin datos"); return r; },
    refetchInterval: BACKUP,
    refetchIntervalInBackground: true,
  });
  useStaffLive({ orders: [QUEUE_KEY], tables: [QUEUE_KEY], alerts: [QUEUE_KEY] });
  const data = q.data;
  const [code, setCode] = useState("");
  const [charging, setCharging] = useState<PosOrder | null>(null);
  const [voiding, setVoiding] = useState<PosOrder | null>(null);
  const [cancelling, setCancelling] = useState<PosOrder | null>(null);
  const [reason, setReason] = useState("");
  const [closing, setClosing] = useState(false);
  const [counted, setCounted] = useState<number | null>(null);
  const [closeNotes, setCloseNotes] = useState("");
  const [opening, setOpening] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showExpired, setShowExpired] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [settling, setSettling] = useState<string | null>(null);
  const [showPending, setShowPending] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: QUEUE_KEY });

  const now = Date.now();
  const groups = useMemo(() => {
    const list = data?.orders ?? [];
    const wait = data?.waitMinutes ?? 30;
    const paid = (o: PosOrder) => !!o.receipt && !o.receipt.voided;
    return {
      waiting: list.filter((o) => !o.receivedAt && o.status !== "cancelled" && (o.online || minutesSince(o.createdAt, now) < wait)).reverse(),
      expired: list.filter((o) => !o.receivedAt && o.status !== "cancelled" && !o.online && minutesSince(o.createdAt, now) >= wait),
      // Rounds of a table account are handled in «Mesas».
      active: list.filter((o) => !o.tabId && o.receivedAt && o.status !== "cancelled" && !(paid(o) && o.deliveredAt)).reverse(),
      closed: list.filter((o) => !o.tabId && o.receivedAt && (o.status === "cancelled" || (paid(o) && o.deliveredAt))),
    };
  }, [data, now]);
  useNewIds(groups.waiting.map((o) => o.id), () => beep(2));

  const screenOn = !!data && data.modules.cocina && data.pos.kitchenScreen;
  const printComanda = !screenOn || !!data?.pos.printWithScreen;
  const mut = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => fn(),
    onSettled: refresh,
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo completar"),
  });
  const run = (fn: () => Promise<unknown>) => mut.mutate(fn);
  const orderOf = (r: unknown) => (r && typeof r === "object" && "order" in r ? (r as { order: PosOrder }).order : null);

  const receive = (value: string) => run(async () => {
    const o = orderOf(await call({ action: "receive", code: value }));
    if (o) { toast.success(`Pedido #${o.code} confirmado`); setCode(""); setOpen(o.id); }
  });
  const sendKitchen = (o: PosOrder) => run(async () => {
    const sent = orderOf(await call({ action: "sendKitchen", id: o.id }));
    if (!sent) return;
    if (printComanda) await doPrint("kitchen", comandaTicket(sent, { reprint: o.kitchen !== "none" }));
    toast.success(o.kitchen === "none" ? (screenOn ? "Comanda enviada a la pantalla de cocina" : "Comanda enviada a cocina") : "Comanda reimpresa");
  });
  const setDone = (o: PosOrder) => run(async () => { await call({ action: "setKitchen", id: o.id, state: "done" }); toast.success(`#${o.code} terminado`); });
  const charge = (tip: number | null, payments: PaymentInput[], customer: EInvoiceCustomer | null) => {
    const o = charging; if (!o || !data) return;
    run(async () => {
      const paid = orderOf(await call({ action: "charge", id: o.id, tip, payments, customer }));
      if (!paid?.receipt) return;
      setCharging(null);
      const cashAtTill = paid.receipt.payments.some((p) => p.method === "efectivo" && !p.byCourier);
      await doPrint("receipt", receiptTicket(paid, paid.receipt, data.pos, { drawer: cashAtTill }));
      toast.success(`${data.pos.docLabel} ${receiptNo(paid.receipt)} generado`);
      const fe = paid.receipt.einvoice;
      if (fe && fe.status !== "issued") toast.warning(fe.status === "rejected" ? `Factura rechazada: ${fe.error}` : "La factura electrónica quedó pendiente: se reintenta sola");
    });
  };
  const reprintReceipt = (o: PosOrder) => { if (o.receipt && data) void doPrint("receipt", receiptTicket(o, o.receipt, data.pos, { copy: true })); };
  const assign = (o: PosOrder, courierId: string) => run(async () => {
    const a = orderOf(await call({ action: "assign", id: o.id, courierId }));
    if (a && data?.pos.dispatchTicket) await doPrint("dispatch", dispatchTicket(a, data.pos));
    toast.success(`#${o.code} asignado`);
  });
  const openTables = new Set((data?.tabs ?? []).filter((t) => t.status === "open" || t.status === "bill").map((t) => t.table));
  const attach = (o: PosOrder) => run(async () => { await call({ action: "attachToTab", id: o.id }); setOpen(null); toast.success(`#${o.code} sumado a la cuenta de la Mesa ${Number(o.table)}`); });
  const deliver = (o: PosOrder) => run(async () => { await call({ action: "deliver", id: o.id }); toast.success(`#${o.code} entregado`); });
  const settle = (courierId: string) => run(async () => {
    const r = await call({ action: "settle", courierId });
    if (r?.kind === "settle" && data) { setSettling(null); await doPrint("receipt", settlementTicket(r.courier, r.amount, r.deliveries, r.at, data.pos)); toast.success(`Liquidación de ${r.courier}: ${fmt(r.amount)}`); }
  });

  const seeAlert = (id: string, soldOut: boolean) => run(async () => { await call({ action: "seeAlert", id, soldOut }); if (soldOut) { await qc.invalidateQueries({ queryKey: ["menu-rows"] }); toast.success("Plato marcado como agotado"); } });

  if (q.isLoading) return <section className="pos-wrap"><p className="py-10 text-center text-muted-foreground">Cargando la caja…</p></section>;
  if (q.isError || !data) return <section className="pos-wrap"><p className="py-10 text-center text-destructive">{q.error instanceof Error ? q.error.message : "No se pudo cargar la caja."}</p></section>;
  const s = data.summary;

  return (
    <section className="pos-wrap space-y-5">
      <KitchenAlerts alerts={data.alerts} onSee={seeAlert} busy={mut.isPending} />
      {data.modules.facturacion && <EInvoiceQueue rows={data.einvoices} onChange={() => void qc.invalidateQueries({ queryKey: QUEUE_KEY })} />}
      {/* Session */}
      {!data.session ? (
        <div className="pos-card pos-open">
          <div><h3><Unlock size={18} /> Abre la caja para empezar a cobrar</h3><p>Escribe el efectivo con el que inicias (base).</p></div>
          <div className="flex gap-2">
            <MoneyInput className="!w-36 text-right" placeholder="Base" value={opening} onChange={setOpening} />
            <button className="btn-fire !py-2.5" disabled={mut.isPending} onClick={() => run(async () => { await call({ action: "openSession", openingCash: opening ?? 0 }); setOpening(null); toast.success("Caja abierta"); })}>Abrir caja</button>
          </div>
        </div>
      ) : (
        <div className="pos-card pos-session">
          <div className="pos-stat"><small>Caja abierta</small><b>{clock(data.session.openedAt)}</b><span>{data.session.openedBy} · base {fmt(data.session.openingCash)}</span></div>
          <div className="pos-stat"><small>Ventas</small><b>{fmt(s?.sales ?? 0)}</b><span>{s?.receipts ?? 0} {s?.receipts === 1 ? "comprobante" : "comprobantes"}</span></div>
          <div className="pos-stat"><small>Propinas</small><b>{fmt(s?.tips ?? 0)}</b><span>aparte de las ventas</span></div>
          <div className="pos-stat"><small>Efectivo esperado</small><b>{fmt(s?.expectedCash ?? 0)}</b><span>{s?.courierCashPending ? `${fmt(s.courierCashPending)} en domiciliarios` : "en el cajón"}</span></div>
          <button className="btn-ghost !px-4 !py-2.5" onClick={() => { setCounted(null); setCloseNotes(""); setClosing(true); }}><Lock size={16} /> Cierre de caja</button>
        </div>
      )}

      {/* Confirm by code */}
      <div className="pos-card">
        <form className="pos-code" onSubmit={(e) => { e.preventDefault(); if (code.trim()) receive(code); }}>
          <label htmlFor="pos-code"><MessageCircle size={18} /> ¿Llegó un pedido por WhatsApp? Escribe su código</label>
          <div className="flex gap-2">
            <span className="pos-code-prefix">#{orderPrefix}-</span>
            <input id="pos-code" className="adm-field !text-lg font-bold tracking-wider" inputMode="numeric" autoComplete="off" placeholder="0142" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="btn-fire !py-2.5" disabled={!code.trim() || mut.isPending}>Confirmar</button>
          </div>
        </form>
        {groups.waiting.length > 0 && (
          <div className="mt-4">
            <p className="pos-sub">Esperando su WhatsApp ({groups.waiting.length})</p>
            <div className="pos-waiting">
              {groups.waiting.map((o) => (
                <button key={o.id} className="pos-wait" onClick={() => receive(o.code)} title="Confirmar que llegó por WhatsApp">
                  <b>#{o.code}</b><span>{o.customerName}</span><span>{deliveryText(o)} · {fmt(o.subtotal + o.tip)}</span><small>{o.online ? "Pagó en línea · tocar para confirmar" : `${ago(o.createdAt)} · tocar si llegó`}</small>
                </button>
              ))}
            </div>
          </div>
        )}
        {groups.expired.length > 0 && (
          <button className="pos-toggle" onClick={() => setShowExpired(!showExpired)}><ChevronDown size={15} className={showExpired ? "rotate-180" : ""} /> No enviados por WhatsApp ({groups.expired.length})</button>
        )}
        {showExpired && <div className="pos-waiting mt-2 opacity-70">{groups.expired.map((o) => (
          <button key={o.id} className="pos-wait" onClick={() => receive(o.code)}><b>#{o.code}</b><span>{o.customerName}</span><small>{ago(o.createdAt)}</small></button>
        ))}</div>}
      </div>

      {/* Active orders */}
      <div>
        <h3 className="pos-h">Pedidos en curso <span>{groups.active.length}</span></h3>
        {groups.active.length === 0 ? <p className="pos-empty">No hay pedidos en curso. Cuando llegue un WhatsApp, escribe su código arriba.</p> : (
          <div className="pos-list">
            {groups.active.map((o) => {
              const paid = !!o.receipt && !o.receipt.voided;
              const expanded = open === o.id;
              const canAssign = data.modules.domicilios && o.delivery === "domicilio";
              return (
                <article key={o.id} className={`pos-order ${expanded ? "open" : ""}`}>
                  <button className="pos-order-head" onClick={() => setOpen(expanded ? null : o.id)} aria-expanded={expanded}>
                    <b className="pos-code-big">#{o.code}</b>
                    <span className="pos-who"><b>{o.customerName}</b><span>{deliveryText(o)} · {clock(o.receivedAt)} · {ago(o.receivedAt)}</span></span>
                    <span className="pos-badges">
                      <Pill tone={o.kitchen === "none" ? "muted" : o.kitchen === "done" ? "green" : "amber"}><ChefHat size={12} /> {kitchenLabel(o.kitchen)}</Pill>
                      <Pill tone={paid || o.online ? "green" : "red"}><Receipt size={12} /> {paid ? "Pagado" : o.online ? "Pagó en línea" : "Por cobrar"}</Pill>
                      {canAssign && <Pill tone={o.courierId ? "ink" : "muted"}><Bike size={12} /> {o.courierId ? o.courier : "Sin asignar"}</Pill>}
                      {o.collected && <Pill tone="green">Cobró {o.courier}: {PAY_LABEL[o.collected.method]} {fmt(o.collected.amount)}</Pill>}
                    </span>
                    <b className="pos-total">{fmt(o.subtotal + o.tip)}</b>
                  </button>
                  {expanded && (
                    <div className="pos-order-body">
                      <ul className="pos-items">
                        {o.items.map((i, k) => <li key={k}><b>{i.qty} ×</b> {i.name}{choiceLines(i.options).map((x) => <small key={x}>{x}</small>)}{i.note && <small>Nota: {i.note}</small>}<span>{fmt(i.total)}</span></li>)}
                      </ul>
                      <div className="pos-meta">
                        {o.delivery === "domicilio" && <p><b>Dirección:</b> {o.address}</p>}
                        <p><b>Teléfono:</b> <a href={`tel:${o.phone}`}><Phone size={13} className="inline" /> {o.phone}</a> · <a href={`https://wa.me/${fullPhone(o.phone, local().country)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></p>
                        <p><b>Pago elegido:</b> {o.payment}{o.cashWith ? ` (paga con ${o.cashWith})` : ""}{o.online ? ` · pagado ${clock(o.online.at)}, transacción ${o.online.ref}` : ""}</p>
                        {o.tipBy === "client" && <p><b>Propina del cliente:</b> {fmt(o.tip)}{o.tipPercent ? ` (${o.tipPercent}%)` : ""}</p>}
                        {o.notes && <p><b>Notas:</b> {o.notes}</p>}
                        {paid && o.receipt && <p><b>{data.pos.docLabel}:</b> {receiptNo(o.receipt)} · {o.receipt.payments.map((p) => `${PAY_LABEL[p.method]} ${fmt(p.amount)}${p.byCourier ? " (domiciliario)" : ""}`).join(" + ")} <EInvoicePill e={o.receipt.einvoice} /></p>}
                      </div>
                    </div>
                  )}
                  <div className="pos-actions">
                    {o.kitchen === "none"
                      ? <button className="btn-fire !px-4 !py-2" onClick={() => sendKitchen(o)} disabled={mut.isPending}><ChefHat size={15} /> Enviar comanda</button>
                      : <button className="pos-btn" onClick={() => sendKitchen(o)} disabled={mut.isPending}><Printer size={14} /> Reimprimir comanda</button>}
                    {!screenOn && (o.kitchen === "pending" || o.kitchen === "preparing") && <button className="pos-btn" onClick={() => setDone(o)}><CheckCircle2 size={14} /> Marcar terminado</button>}
                    {!paid
                      ? <button className="btn-fire !px-4 !py-2" onClick={() => setCharging(o)} disabled={!data.session}><Wallet size={15} /> {data.session ? "Facturar" : "Abre la caja para cobrar"}</button>
                      : <button className="pos-btn" onClick={() => reprintReceipt(o)}><Printer size={14} /> Reimprimir comprobante</button>}
                    {canAssign && !o.deliveredAt && (
                      <select aria-label="Asignar domiciliario" className="pos-select" value="" onChange={(e) => e.target.value && assign(o, e.target.value)}>
                        <option value="">{o.courierId ? `Reasignar (${o.courier})` : "Asignar domiciliario…"}</option>
                        {data.couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    )}
                    {canAssign && o.courierId && <button className="pos-btn" onClick={() => void doPrint("dispatch", dispatchTicket(o, data.pos))}><Printer size={14} /> Despacho</button>}
                    {data.modules.mesero && o.delivery === "mesa" && !paid && !o.online && openTables.has(String(Number(o.table))) && <button className="pos-btn" disabled={mut.isPending} onClick={() => attach(o)}><Armchair size={14} /> Sumar a la cuenta de Mesa {Number(o.table)}</button>}
                    {(!canAssign || !o.courierId) && <button className="pos-btn" onClick={() => deliver(o)}><CheckCircle2 size={14} /> Entregado</button>}
                    <span className="flex-1" />
                    {!paid && <button className="pos-btn danger" onClick={() => { setReason(""); setCancelling(o); }}><XCircle size={14} /> Cancelar</button>}
                    {paid && canVoid(role) && <button className="pos-btn danger" onClick={() => { setReason(""); setVoiding(o); }}><RotateCcw size={14} /> Anular comprobante</button>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {data.modules.mesero && <TabsSection tabs={data.tabs} pos={data.pos} invoicing={data.modules.facturacion} hasSession={!!data.session} role={role} screenOn={screenOn} printComanda={printComanda} busy={mut.isPending} run={run} print={doPrint} />}

      {/* Riders */}
      {data.modules.domicilios && data.couriers.length > 0 && (
        <div className="pos-card">
          <h3 className="pos-h !mb-3"><Bike size={18} /> Domiciliarios</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.couriers.map((c) => (
              <div key={c.id} className="pos-courier">
                <span><b>{c.name}</b><small>{c.pendingCash ? `Debe entregar ${fmt(c.pendingCash)} en efectivo` : "Sin efectivo pendiente"}</small></span>
                <button className="pos-btn" disabled={!data.session || mut.isPending} onClick={() => setSettling(c.id)}>Liquidar</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Closed */}
      {groups.closed.length > 0 && (
        <div>
          <button className="pos-toggle" onClick={() => setShowClosed(!showClosed)}><ChevronDown size={15} className={showClosed ? "rotate-180" : ""} /> Cerrados y cancelados ({groups.closed.length})</button>
          {showClosed && <div className="pos-list mt-2">{groups.closed.map((o) => (
            <div key={o.id} className="pos-closed">
              <b>#{o.code}</b><span>{o.customerName} · {deliveryText(o)}</span>
              {o.status === "cancelled" ? <Pill tone="red">Cancelado</Pill> : <Pill tone="green">{o.receipt ? receiptNo(o.receipt) : "Pagado"}</Pill>}
              <EInvoicePill e={o.receipt?.einvoice} />
              <b>{fmt(o.subtotal + o.tip)}</b>
              {o.receipt && !o.receipt.voided && <button className="pos-btn" onClick={() => reprintReceipt(o)}><Printer size={14} /></button>}
              {o.receipt && !o.receipt.voided && canVoid(role) && <button className="pos-btn danger" onClick={() => { setReason(""); setVoiding(o); }}><RotateCcw size={14} /></button>}
            </div>
          ))}</div>}
        </div>
      )}

      <SettleDialog courierId={settling} onClose={() => setSettling(null)} onConfirm={settle} busy={mut.isPending} />
      <PendingLogDialog open={showPending} onClose={() => setShowPending(false)} />
      <ChargeDialog order={charging} open={!!charging} onClose={() => setCharging(null)} onCharge={charge} busy={mut.isPending}
        tipOptions={data.pos.tipOptions} courierAllowed={data.modules.domicilios} invoicing={data.modules.facturacion} />

      <ReasonDialog open={!!cancelling} title={`Cancelar pedido #${cancelling?.code ?? ""}`} label="Motivo de la cancelación" value={reason} onChange={setReason} busy={mut.isPending}
        confirm="Cancelar pedido" onClose={() => setCancelling(null)} onConfirm={() => { const o = cancelling!; run(async () => { await call({ action: "cancel", id: o.id, reason }); setCancelling(null); toast.success(`#${o.code} cancelado`); }); }} />
      <ReasonDialog open={!!voiding} title={`Anular ${data.pos.docLabel.toLowerCase()}`} label="Motivo de la anulación (queda registrado)" value={reason} onChange={setReason} busy={mut.isPending}
        confirm="Anular" onClose={() => setVoiding(null)} onConfirm={() => { const o = voiding!; run(async () => { await call({ action: "void", id: o.id, reason }); setVoiding(null); toast.success("Comprobante anulado. El pedido vuelve a «Por cobrar»."); }); }} />

      <Dialog open={closing} onOpenChange={(o) => !mut.isPending && setClosing(o)}>
        <DialogContent className="bg-card sm:max-w-md">
          <DialogHeader><DialogTitle className="text-[var(--amber)]">Cierre de caja</DialogTitle><DialogDescription>Cuenta el efectivo del cajón y escríbelo.</DialogDescription></DialogHeader>
          {s && <div className="space-y-1 rounded-xl border bg-[var(--card2)] p-3 text-sm">
            {PAY_METHODS.filter((m) => s.byMethod[m] > 0).map((m) => <div key={m} className="flex justify-between"><span>{PAY_LABEL[m]}</span><b>{fmt(s.byMethod[m])}</b></div>)}
            <div className="flex justify-between border-t pt-1"><span>Base inicial</span><b>{fmt(data.session?.openingCash ?? 0)}</b></div>
            <div className="flex justify-between"><span>Liquidaciones de domicilio</span><b>{fmt(s.settlements)}</b></div>
            <TipsDetail s={s} />
            {s.einvoices && s.einvoices.issued + s.einvoices.pending > 0 && <p className="text-sm">Facturas electrónicas: <b>{s.einvoices.issued} emitidas</b>{s.einvoices.pending > 0 && <b className="text-destructive"> · {s.einvoices.pending} pendientes</b>}</p>}
            <div className="flex justify-between text-base"><span className="font-bold">Efectivo esperado</span><b>{fmt(s.expectedCash)}</b></div>
            {s.courierCashPending > 0 && <button type="button" className="text-left text-xs text-destructive underline" onClick={() => setShowPending(true)}>Hay {fmt(s.courierCashPending)} sin liquidar en domiciliarios. Ver de dónde viene</button>}
          </div>}
          <label className="block text-sm">Efectivo contado
            <MoneyInput className="mt-1 text-right text-lg font-bold" value={counted} onChange={setCounted} autoFocus />
          </label>
          {counted != null && s && <p className={`text-sm font-bold ${counted - s.expectedCash >= 0 ? "text-[var(--wa)]" : "text-destructive"}`}>{counted - s.expectedCash >= 0 ? "Sobrante" : "Faltante"}: {fmt(Math.abs(counted - s.expectedCash))}</p>}
          <input className="adm-field" placeholder="Observaciones (opcional)" maxLength={200} value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} />
          <button className="btn-fire" disabled={counted == null || mut.isPending} onClick={() => run(async () => {
            const r = await call({ action: "closeSession", counted: counted ?? 0, notes: closeNotes });
            if (r?.kind === "closed") { setClosing(false); await doPrint("receipt", closeTicket(r, data.pos)); toast.success("Caja cerrada"); }
          })}>Cerrar caja e imprimir</button>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ReasonDialog({ open, title, label, value, onChange, onClose, onConfirm, confirm, busy }: { open: boolean; title: string; label: string; value: string; onChange: (v: string) => void; onClose: () => void; onConfirm: () => void; confirm: string; busy: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="bg-card sm:max-w-md">
        <DialogHeader><DialogTitle className="text-[var(--amber)]">{title}</DialogTitle></DialogHeader>
        <label className="block text-sm">{label}<input className="adm-field mt-1" maxLength={160} value={value} onChange={(e) => onChange(e.target.value)} autoFocus /></label>
        <div className="flex justify-end gap-2">
          <button className="pos-btn" onClick={onClose}>Volver</button>
          <button className="pos-btn danger solid" disabled={value.trim().length < 3 || busy} onClick={onConfirm}>{confirm}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
