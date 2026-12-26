import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ChefHat, ChevronDown, Minus, Plus, Printer, Receipt, RotateCcw, Users, Wallet, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmt } from "@/lib/money";
import { choiceLines } from "@/lib/menu";
import { PAY_LABEL, type PaymentInput, type PosSettings } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import type { PosTab, TabReceipt } from "@/lib/mesas.server";
import { paidUnits, selectionSubtotal, splitEqual, type PartItem, type TabItem } from "@/lib/mesas";
import { canVoid, type TeamRole } from "@/lib/team-rules";
import { comandaTicket, precuentaTicket, receiptNo, tabReceiptTicket, type Ticket } from "@/lib/tickets";
import type { PrinterRole } from "@/lib/printing";
import { ChargeDialog } from "./ChargeDialog";
import { EInvoicePill } from "./EInvoiceQueue";
import type { EInvoiceCustomer } from "@/lib/einvoice";
import { Pill, ago, beep, clock, kitchenLabel, minutesSince, useNewIds, usePosCall } from "./shared";

type Print = (role: PrinterRole, ticket: Ticket, opts?: { copies?: number }) => Promise<void>;
type Part = { amount?: number; items?: PartItem[]; subtotal: number; label: string };

/** A table bill shown to ChargeDialog as if it were one order (only the fields the dialog reads matter). */
function asOrder(tab: PosTab, subtotal: number): PosOrder {
  return {
    id: tab.id, code: `Mesa ${tab.table}`, createdAt: tab.openedAt, receivedAt: tab.openedAt, status: "confirmed", cancelReason: "",
    customerName: `Mesa ${tab.table}`, phone: "", delivery: "mesa", table: tab.table, address: "", payment: "Efectivo", cashWith: "", notes: "",
    subtotal, tip: 0, tipPercent: null, tipBy: "none", kitchen: "none", kitchenSentAt: null, kitchenStartedAt: null, kitchenDoneAt: null,
    courierId: null, courier: "", dispatchedAt: null, deliveredAt: null, receipt: null, items: [],
    tabId: tab.id, round: null, source: "mesero", waiterId: tab.waiterId, waiter: tab.waiter, servedAt: null, comandaPrinted: true, collected: null, online: null,
  };
}
const unpaidItems = (tab: PosTab) => {
  const paid = paidUnits(tab.receipts);
  return tab.rounds.filter((r) => r.status !== "cancelled").flatMap((r) => r.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, unit: i.unit, left: i.qty - (paid.get(i.id) ?? 0), round: r.round })));
};

/** Caja · Mesas: open table accounts, comandas of the waiters' rounds, precuenta and charging (whole or split). */
export function TabsSection({ tabs, pos, invoicing = false, hasSession, role, screenOn, printComanda, busy, run, print }: {
  tabs: PosTab[]; pos: PosSettings; invoicing?: boolean; hasSession: boolean; role: TeamRole; screenOn: boolean; printComanda: boolean; busy: boolean;
  run: (fn: () => Promise<unknown>) => void; print: Print;
}) {
  const call = usePosCall();
  const [open, setOpen] = useState<string | null>(null);
  const [splitting, setSplitting] = useState<PosTab | null>(null);
  const [charging, setCharging] = useState<{ tab: PosTab; part: Part } | null>(null);
  const [reason, setReason] = useState<{ kind: "void"; receipt: TabReceipt } | { kind: "cancel"; round: PosOrder } | null>(null);
  const [text, setText] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const active = useMemo(() => tabs.filter((t) => t.status === "open" || t.status === "bill").sort((a, b) => (a.status === "bill" ? 0 : 1) - (b.status === "bill" ? 0 : 1) || a.openedAt.localeCompare(b.openedAt)), [tabs]);
  const closed = tabs.filter((t) => t.status === "closed").reverse();
  useNewIds(active.filter((t) => t.status === "bill").map((t) => t.id), () => beep(2));

  // Waiters' rounds: one till computer claims each new round and prints its comanda.
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!printComanda) return;
    for (const t of active) for (const r of t.rounds) {
      if (r.source !== "mesero" || r.comandaPrinted || r.kitchen === "none" || r.status === "cancelled" || tried.current.has(r.id) || minutesSince(r.kitchenSentAt) >= 10) continue;
      tried.current.add(r.id);
      void (async () => {
        try {
          const res = await call({ action: "claimComanda", id: r.id });
          if (res?.kind === "claim" && res.order) await print("kitchen", comandaTicket(res.order));
        } catch { tried.current.delete(r.id); }
      })();
    }
  }, [tabs, printComanda]); // eslint-disable-line react-hooks/exhaustive-deps

  const charge = (tip: number | null, payments: PaymentInput[], customer: EInvoiceCustomer | null) => {
    const c = charging; if (!c) return;
    run(async () => {
      const r = await call({ action: "chargeTab", tabId: c.tab.id, items: c.part.items, amount: c.part.items ? undefined : c.part.amount, tip: tip ?? 0, payments, customer });
      if (r?.kind !== "tabCharged") return;
      setCharging(null);
      const cash = r.receipt.payments.some((p) => p.method === "efectivo");
      await print("receipt", tabReceiptTicket(r.tab, r.receipt, pos, { drawer: cash }));
      toast.success(r.tab.status === "closed" ? `Mesa ${r.tab.table} pagada y libre` : `Parte cobrada · saldo ${fmt(r.tab.remaining)}`);
      const fe = r.receipt.einvoice;
      if (fe && fe.status !== "issued") toast.warning(fe.status === "rejected" ? `Factura rechazada: ${fe.error}` : "La factura electrónica quedó pendiente: se reintenta sola");
    });
  };
  const sendRound = (r: PosOrder) => run(async () => {
    const res = await call({ action: "sendKitchen", id: r.id });
    if (res?.kind === "order" && printComanda) await print("kitchen", comandaTicket(res.order, { reprint: r.kitchen !== "none" }));
    toast.success(r.kitchen === "none" ? "Comanda enviada a cocina" : "Comanda reimpresa");
  });

  if (!active.length && !closed.length) return null;
  return (
    <div>
      <h3 className="pos-h">Mesas <span>{active.length}</span></h3>
      {active.length === 0 ? <p className="pos-empty">No hay mesas abiertas.</p> : (
        <div className="pos-list">
          {active.map((t) => {
            const expanded = open === t.id;
            const ready = t.rounds.some((r) => r.status !== "cancelled" && r.kitchen === "done" && !r.servedAt);
            const pending = t.rounds.some((r) => r.status !== "cancelled" && (r.kitchen === "pending" || r.kitchen === "preparing"));
            const paidParts = t.receipts.filter((x) => !x.voided);
            return (
              <article key={t.id} className={`pos-order ${expanded ? "open" : ""} ${t.status === "bill" ? "pos-bill" : ""}`}>
                <button className="pos-order-head" onClick={() => setOpen(expanded ? null : t.id)} aria-expanded={expanded}>
                  <b className="pos-code-big">Mesa {t.table}</b>
                  <span className="pos-who"><b>{t.waiter || "Sin mesero"}{t.guests ? ` · ${t.guests} pers.` : ""}</b><span>{t.zone ? `${t.zone} · ` : ""}{t.rounds.filter((r) => r.status !== "cancelled").length} rondas · abierta {ago(t.openedAt)}</span></span>
                  <span className="pos-badges">
                    {t.status === "bill" && <Pill tone="red"><Receipt size={12} /> Pidió la cuenta</Pill>}
                    {pending && <Pill tone="amber"><ChefHat size={12} /> En cocina</Pill>}
                    {ready && <Pill tone="green"><ChefHat size={12} /> Listo para llevar</Pill>}
                    {t.rounds.filter((r) => r.online && r.status !== "cancelled").map((r) => <Pill key={r.id} tone="amber">#{r.code} pagó en línea {fmt(r.subtotal + r.tip)}</Pill>)}
                    {paidParts.length > 0 && <Pill tone="ink">Pagado {fmt(t.paid)}</Pill>}
                  </span>
                  <b className="pos-total">{fmt(t.remaining)}</b>
                </button>
                {expanded && (
                  <div className="pos-order-body !grid-cols-1">
                    {t.rounds.map((r) => (
                      <div key={r.id} className={`mesa-round ${r.status === "cancelled" ? "cancelled" : ""}`}>
                        <header>
                          <b>Ronda {r.round}</b><span>#{r.code} · {clock(r.kitchenSentAt ?? r.receivedAt)}{r.source === "web" ? " · pedido web" : r.waiter ? ` · ${r.waiter}` : ""}</span>
                          {r.status === "cancelled" ? <Pill tone="red">Cancelada</Pill> : <Pill tone={r.kitchen === "done" ? "green" : r.kitchen === "none" ? "muted" : "amber"}><ChefHat size={12} /> {r.servedAt ? "Entregada" : kitchenLabel(r.kitchen)}</Pill>}
                          <b className="ml-auto">{fmt(r.subtotal)}</b>
                        </header>
                        <ul>{r.items.map((i) => <li key={i.id}><b>{i.qty}×</b> {i.name}{choiceLines(i.options).map((x) => <small key={x}> · {x}</small>)}{i.note && <small className="note"> · {i.note}</small>}</li>)}</ul>
                        {r.notes && <p className="text-xs text-muted-foreground">Notas: {r.notes}</p>}
                        {r.status !== "cancelled" && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {r.kitchen === "none"
                              ? <button className="btn-fire !px-3 !py-1.5 text-sm" disabled={busy} onClick={() => sendRound(r)}><ChefHat size={14} /> Enviar comanda</button>
                              : <button className="pos-btn" onClick={() => void print("kitchen", comandaTicket(r, { reprint: true }))}><Printer size={14} /> Reimprimir comanda</button>}
                            {!screenOn && (r.kitchen === "pending" || r.kitchen === "preparing") && <button className="pos-btn" disabled={busy} onClick={() => run(async () => { await call({ action: "setKitchen", id: r.id, state: "done" }); toast.success(`Ronda ${r.round} terminada`); })}><CheckCircle2 size={14} /> Marcar terminado</button>}
                            {!paidParts.length && <button className="pos-btn danger" onClick={() => { setText(""); setReason({ kind: "cancel", round: r }); }}><XCircle size={14} /> Cancelar ronda</button>}
                          </div>
                        )}
                      </div>
                    ))}
                    {t.receipts.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="pos-sub !mb-0">Pagos de la mesa</p>
                        {t.receipts.map((x) => <ReceiptRow key={x.id} r={x} tab={t} pos={pos} role={role} print={print} onVoid={() => { setText(""); setReason({ kind: "void", receipt: x }); }} />)}
                      </div>
                    )}
                    <div className="space-y-1 rounded-xl border bg-[var(--card2)] p-3 text-sm">
                      <div className="flex justify-between"><span>Consumo</span><b>{fmt(t.subtotal)}</b></div>
                      {t.paid > 0 && <div className="flex justify-between"><span>Pagado</span><b>{fmt(t.paid)}</b></div>}
                      <div className="flex justify-between text-base"><span className="font-bold">Saldo</span><b>{fmt(t.remaining)}</b></div>
                      {t.clientTip > 0 && <p className="text-xs text-muted-foreground">En sus pedidos web el cliente eligió {fmt(t.clientTip)} de propina.</p>}
                    </div>
                  </div>
                )}
                <div className="pos-actions">
                  <button className="pos-btn" disabled={!t.subtotal} onClick={() => void print("receipt", precuentaTicket(t, pos, pos.tipOptions))}><Printer size={14} /> Precuenta</button>
                  <button className="btn-fire !px-4 !py-2" disabled={!hasSession || !t.remaining || busy} onClick={() => setSplitting(t)}><Wallet size={15} /> {hasSession ? "Cobrar mesa" : "Abre la caja para cobrar"}</button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {closed.length > 0 && <>
        <button className="pos-toggle" onClick={() => setShowClosed(!showClosed)}><ChevronDown size={15} className={showClosed ? "rotate-180" : ""} /> Mesas cobradas hoy ({closed.length})</button>
        {showClosed && <div className="pos-list mt-2">{closed.map((t) => (
          <div key={t.id} className="pos-card !p-3 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-sm"><b>Mesa {t.table}</b><span className="text-muted-foreground">{t.waiter} · {clock(t.closedAt)}</span><b className="ml-auto">{fmt(t.subtotal)}</b></div>
            {t.receipts.map((x) => <ReceiptRow key={x.id} r={x} tab={t} pos={pos} role={role} print={print} onVoid={() => { setText(""); setReason({ kind: "void", receipt: x }); }} />)}
          </div>
        ))}</div>}
      </>}

      <SplitDialog tab={splitting} onClose={() => setSplitting(null)} onNext={(part) => { const t = splitting!; setSplitting(null); setCharging({ tab: t, part }); }} />
      <ChargeDialog order={charging ? asOrder(charging.tab, charging.part.subtotal) : null} open={!!charging} onClose={() => setCharging(null)} onCharge={charge} busy={busy}
        tipOptions={pos.tipOptions} courierAllowed={false} invoicing={invoicing}
        heading={charging ? `Cobrar Mesa ${charging.tab.table}` : undefined} subheading={charging?.part.label} />

      <Dialog open={!!reason} onOpenChange={(o) => { if (!o && !busy) setReason(null); }}>
        <DialogContent className="bg-card sm:max-w-md">
          <DialogHeader><DialogTitle className="text-[var(--amber)]">{reason?.kind === "void" ? `Anular ${pos.docLabel.toLowerCase()} ${receiptNo(reason.receipt)}` : `Cancelar ronda ${reason?.kind === "cancel" ? reason.round.round : ""}`}</DialogTitle>
            <DialogDescription>{reason?.kind === "void" ? "El valor vuelve al saldo de la mesa. Queda registrado." : "La ronda deja de sumar en la cuenta de la mesa."}</DialogDescription></DialogHeader>
          <label className="block text-sm">Motivo<input className="adm-field mt-1" maxLength={160} value={text} onChange={(e) => setText(e.target.value)} autoFocus /></label>
          <div className="flex justify-end gap-2">
            <button className="pos-btn" onClick={() => setReason(null)}>Volver</button>
            <button className="pos-btn danger solid" disabled={text.trim().length < 3 || busy} onClick={() => {
              const r = reason!;
              run(async () => {
                if (r.kind === "void") await call({ action: "voidTab", receiptId: r.receipt.id, reason: text });
                else await call({ action: "cancel", id: r.round.id, reason: text });
                setReason(null);
                toast.success(r.kind === "void" ? "Comprobante anulado" : "Ronda cancelada");
              });
            }}>{reason?.kind === "void" ? "Anular" : "Cancelar ronda"}</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ReceiptRow({ r, tab, pos, role, print, onVoid }: { r: TabReceipt; tab: PosTab; pos: PosSettings; role: TeamRole; print: Print; onVoid: () => void }) {
  return (
    <div className={`pos-closed !py-2 ${r.voided ? "opacity-60" : ""}`}>
      <b>{receiptNo(r)}</b>
      <span>{r.voided ? "Anulado" : r.payments.map((p) => `${PAY_LABEL[p.method]} ${fmt(p.amount)}`).join(" + ")}{r.items ? " · por platos" : ""}</span>
      <EInvoicePill e={r.einvoice} />
      <b>{fmt(r.total)}</b>
      {!r.voided && <button className="pos-btn" aria-label="Reimprimir" onClick={() => void print("receipt", tabReceiptTicket(tab, r, pos, { copy: true }))}><Printer size={14} /></button>}
      {!r.voided && canVoid(role) && <button className="pos-btn danger" aria-label="Anular" onClick={onVoid}><RotateCcw size={14} /></button>}
    </div>
  );
}

/** Step 1 of charging a table: the whole balance, equal parts or chosen dishes. */
function SplitDialog({ tab, onClose, onNext }: { tab: PosTab | null; onClose: () => void; onNext: (p: Part) => void }) {
  const [mode, setMode] = useState<"all" | "equal" | "items">("all");
  const [parts, setParts] = useState(2);
  const [sel, setSel] = useState<Record<string, number>>({});
  useEffect(() => { if (tab) { setMode("all"); setSel({}); setParts(tab.guests && tab.guests > 1 ? Math.min(tab.guests, 10) : 2); } }, [tab?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!tab) return null;
  const items = unpaidItems(tab).filter((i) => i.left > 0);
  const chosen: PartItem[] = Object.entries(sel).filter(([, q]) => q > 0).map(([id, qty]) => ({ id, qty }));
  const equal = splitEqual(tab.remaining, parts);
  const subtotal = mode === "all" ? tab.remaining : mode === "equal" ? equal[0] ?? tab.remaining : selectionSubtotal(items as TabItem[], chosen);
  const over = mode === "items" && subtotal > tab.remaining;
  const label = mode === "all" ? `Saldo completo de la mesa` : mode === "equal" ? `Parte 1 de ${equal.length} iguales (saldo ${fmt(tab.remaining)})` : `${chosen.reduce((s, c) => s + c.qty, 0)} platos elegidos`;
  return (
    <Dialog open={!!tab} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto bg-card sm:max-w-lg">
        <DialogHeader><DialogTitle className="text-[var(--amber)]">Cobrar Mesa {tab.table}</DialogTitle><DialogDescription>Saldo {fmt(tab.remaining)} de {fmt(tab.subtotal)}</DialogDescription></DialogHeader>
        <div className="mesa-opts three">
          <button type="button" className={mode === "all" ? "on" : ""} onClick={() => setMode("all")}>Todo</button>
          <button type="button" className={mode === "equal" ? "on" : ""} onClick={() => setMode("equal")}>Partes iguales</button>
          <button type="button" className={mode === "items" ? "on" : ""} onClick={() => setMode("items")} disabled={!items.length}>Por platos</button>
        </div>
        {mode === "equal" && (
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-3"><span>¿Entre cuántos?</span>
              <div className="mesa-stepper sm"><button type="button" aria-label="Menos" onClick={() => setParts((p) => Math.max(2, p - 1))}><Minus size={14} /></button><b><Users size={13} /> {parts}</b><button type="button" aria-label="Más" onClick={() => setParts((p) => Math.min(20, p + 1))}><Plus size={14} /></button></div>
            </div>
            <p className="text-muted-foreground">{equal.map((v) => fmt(v)).join(" + ")}. Cobra una parte; vuelve a «Cobrar mesa» para la siguiente.</p>
          </div>
        )}
        {mode === "items" && (
          <ul className="mesa-split">
            {items.map((i) => {
              const q = sel[i.id] ?? 0;
              return (
                <li key={i.id}>
                  <span className="min-w-0 flex-1"><b>{i.name}</b><small>{fmt(i.unit)} c/u · faltan {i.left}{i.round ? ` · ronda ${i.round}` : ""}</small></span>
                  <div className="mesa-stepper sm">
                    <button type="button" aria-label="Menos" onClick={() => setSel((s) => ({ ...s, [i.id]: Math.max(0, q - 1) }))}><Minus size={14} /></button>
                    <b>{q}</b>
                    <button type="button" aria-label="Más" onClick={() => setSel((s) => ({ ...s, [i.id]: Math.min(i.left, q + 1) }))}><Plus size={14} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex items-center justify-between gap-3 border-t pt-3">
          <span className={`text-sm font-semibold ${over ? "text-destructive" : ""}`}>{over ? `Supera el saldo (${fmt(tab.remaining)})` : <>A cobrar: <b className="text-lg">{fmt(subtotal)}</b></>}</span>
          <button className="btn-fire !px-5 !py-3" disabled={!subtotal || over} onClick={() => onNext(mode === "items" ? { items: chosen, subtotal, label } : { amount: subtotal, subtotal, label })}>Continuar</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
