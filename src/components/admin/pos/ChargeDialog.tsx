import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MoneyInput } from "@/components/admin/MoneyInput";
import { fmt } from "@/lib/money";
import { CART_TO_METHOD, PAY_LABEL, payMethods, changeFor, paymentError, tipFor, validTip, type PaymentInput, type PayMethod } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import { DOC_TYPES, customerError, type DocCode, type EInvoiceCustomer } from "@/lib/einvoice";
import { digits } from "./shared";

type Row = { method: PayMethod; amount: string; reference: string; received: string; byCourier: boolean };

/**
 * Split payment for one order. The tip the customer chose in the cart is shown as a fixed value;
 * otherwise the cashier can add one here.
 */
export function ChargeDialog({ order, open, onClose, onCharge, tipOptions, courierAllowed, busy, title = "Cobrar pedido", fixedTotal, heading, subheading, invoicing = false }: {
  order: PosOrder | null; open: boolean; onClose: () => void; tipOptions: number[]; courierAllowed: boolean; busy: boolean;
  onCharge: (tip: number | null, payments: PaymentInput[], customer: EInvoiceCustomer | null) => void;
  /** Facturación module: offer "consumidor final" or the customer's data for the electronic invoice. */
  invoicing?: boolean | undefined;
  /** Rider mode: only change how the same total was paid. */
  title?: string; fixedTotal?: number;
  /** Table bills: own title and description instead of "Cobrar pedido #code". */
  heading?: string | undefined; subheading?: string | undefined;
}) {
  const clientTip = order?.tipBy === "client" ? order.tip : null;
  const [tipChoice, setTipChoice] = useState<"none" | number | "other">("none");
  const [tipOther, setTipOther] = useState("");
  const subtotal = order?.subtotal ?? 0;
  const tip = fixedTotal != null ? 0 : clientTip ?? (tipChoice === "none" ? 0 : tipChoice === "other" ? digits(tipOther) : tipFor(subtotal, tipChoice));
  const total = fixedTotal ?? subtotal + tip;
  const [rows, setRows] = useState<Row[]>([]);
  const [withData, setWithData] = useState(false);
  const [cust, setCust] = useState<EInvoiceCustomer>({ docType: "13", id: "", name: "", email: "", phone: "", address: "" });

  useEffect(() => {
    if (!open || !order) return;
    setTipChoice("none"); setTipOther("");
    setWithData(false); setCust({ docType: "13", id: "", name: order.customerName ?? "", email: "", phone: order.phone ?? "", address: "" });
    // If the rider already charged it, bill it the way the customer paid.
    const first = (fixedTotal == null ? order.collected?.method : undefined) ?? (order.online ? "enlinea" : undefined) ?? CART_TO_METHOD[order.payment] ?? "efectivo";
    const amount = fixedTotal ?? order.subtotal + (order.tipBy === "client" ? order.tip : 0);
    setRows([{ method: first, amount: String(amount), reference: (order.online?.ref ?? "").slice(0, 40), received: "", byCourier: courierAllowed && first === "efectivo" && fixedTotal == null && order.delivery === "domicilio" }]);
  }, [open, order?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep a single payment line in step with the total when the tip changes.
  useEffect(() => { setRows((r) => (r.length === 1 ? [{ ...r[0]!, amount: String(total) }] : r)); }, [total]);

  const payments: PaymentInput[] = useMemo(() => rows.map((r) => ({
    method: r.method, amount: digits(r.amount), reference: r.reference.trim() || undefined,
    cashReceived: r.method === "efectivo" && r.received.trim() && !r.byCourier ? digits(r.received) : null,
    byCourier: r.method === "efectivo" && r.byCourier,
  })), [rows]);
  const sum = payments.reduce((s, p) => s + p.amount, 0);
  const tipError = fixedTotal == null && clientTip == null && !validTip(subtotal, tip) ? `La propina no puede superar ${fmt(Math.floor(subtotal / 2))}` : null;
  const customer = invoicing && fixedTotal == null && withData ? cust : null;
  const error = tipError ?? paymentError(total, payments) ?? customerError(customer);
  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const addRow = () => {
    const rest = Math.max(0, total - sum);
    const used = new Set(rows.map((r) => r.method));
    const method = payMethods().find((m) => !used.has(m)) ?? "tarjeta";
    setRows((r) => [...r, { method, amount: String(rest), reference: "", received: "", byCourier: false }]);
  };

  if (!order) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-[var(--amber)]">{heading ?? `${title} #${order.code}`}</DialogTitle>
          <DialogDescription>{subheading ?? `${order.customerName} · ${order.items.reduce((s, i) => s + i.qty, 0)} platos`}</DialogDescription>
        </DialogHeader>

        {fixedTotal == null && (
          <div className="space-y-2 rounded-xl border bg-[var(--card2)] p-3 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><b>{fmt(subtotal)}</b></div>
            {clientTip != null ? (
              <div className="flex justify-between"><span>Propina elegida por el cliente{order.tipPercent ? ` (${order.tipPercent}%)` : ""}</span><b>{fmt(clientTip)}</b></div>
            ) : (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Propina voluntaria (pregúntale al cliente)</p>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className={`qr-seg ${tipChoice === "none" ? "on" : ""}`} onClick={() => setTipChoice("none")}>Sin propina</button>
                  {tipOptions.map((p) => <button key={p} type="button" className={`qr-seg ${tipChoice === p ? "on" : ""}`} onClick={() => setTipChoice(p)}>{p}% · {fmt(tipFor(subtotal, p))}</button>)}
                  <button type="button" className={`qr-seg ${tipChoice === "other" ? "on" : ""}`} onClick={() => setTipChoice("other")}>Otro</button>
                </div>
                {tipChoice === "other" && <MoneyInput className="mt-2 !w-40" placeholder="Valor" value={tipOther === "" ? null : Number(tipOther)} onChange={(n) => setTipOther(n == null ? "" : String(n))} autoFocus />}
              </div>
            )}
            <div className="flex justify-between border-t pt-2 text-base"><span className="font-bold">Total a cobrar</span><b className="text-lg">{fmt(total)}</b></div>
          </div>
        )}
        {invoicing && fixedTotal == null && (
          <div className="space-y-2 rounded-xl border p-3 text-sm">
            <p className="text-xs font-semibold text-muted-foreground">Factura electrónica</p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={`qr-seg ${!withData ? "on" : ""}`} onClick={() => setWithData(false)}>Consumidor final</button>
              <button type="button" className={`qr-seg ${withData ? "on" : ""}`} onClick={() => setWithData(true)}>Con datos del cliente</button>
            </div>
            {withData && (
              <div className="grid gap-2 sm:grid-cols-2">
                <select aria-label="Tipo de documento" className="adm-field" value={cust.docType} onChange={(e) => setCust({ ...cust, docType: e.target.value as DocCode })}>
                  {DOC_TYPES.map((d) => <option key={d.code} value={d.code}>{d.label}</option>)}
                </select>
                <input aria-label="Número de documento" className="adm-field" placeholder={cust.docType === "31" ? "NIT sin dígito de verificación" : "Número de documento"} inputMode={cust.docType === "41" ? "text" : "numeric"} value={cust.id} onChange={(e) => setCust({ ...cust, id: e.target.value })} />
                <input aria-label="Nombre o razón social" className="adm-field sm:col-span-2" placeholder={cust.docType === "31" ? "Razón social" : "Nombre completo"} value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} />
                <input aria-label="Correo" className="adm-field" type="email" placeholder="Correo (le llega la factura)" value={cust.email} onChange={(e) => setCust({ ...cust, email: e.target.value })} />
                <input aria-label="Teléfono" className="adm-field" inputMode="tel" placeholder="Teléfono" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: e.target.value })} />
              </div>
            )}
          </div>
        )}
        {fixedTotal != null && <p className="rounded-xl border bg-[var(--card2)] p-3 text-sm">Total del pedido: <b>{fmt(fixedTotal)}</b>. Registra cómo pagó el cliente.</p>}

        <div className="space-y-2.5">
          {rows.map((r, i) => {
            const p = payments[i]!;
            return (
              <div key={i} className="space-y-2 rounded-xl border p-3">
                <div className="flex gap-2">
                  <select aria-label="Medio de pago" className="adm-field !w-auto flex-1" value={r.method} onChange={(e) => set(i, { method: e.target.value as PayMethod, byCourier: false, received: "" })}>
                    {payMethods().map((m) => <option key={m} value={m}>{PAY_LABEL[m]}</option>)}
                  </select>
                  <MoneyInput aria-label="Valor" className="!w-32 text-right font-semibold" value={r.amount ? Number(r.amount) : null} onChange={(n) => set(i, { amount: n == null ? "" : String(n) })} />
                  {rows.length > 1 && <button type="button" className="icon-btn" aria-label="Quitar pago" onClick={() => setRows((x) => x.filter((_, k) => k !== i))}><Trash2 size={16} /></button>}
                </div>
                {r.method === "efectivo" ? (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    {courierAllowed && order.delivery === "domicilio" && fixedTotal == null && (
                      <label className="inline-flex items-center gap-2"><input type="checkbox" checked={r.byCourier} onChange={(e) => set(i, { byCourier: e.target.checked, received: "" })} /> Lo cobra el domiciliario</label>
                    )}
                    {!r.byCourier && fixedTotal == null && <>
                      <label className="inline-flex items-center gap-2">Recibido <MoneyInput className="!w-28 text-right" placeholder={order.cashWith || "0"} value={r.received ? Number(r.received) : null} onChange={(n) => set(i, { received: n == null ? "" : String(n) })} /></label>
                      {p.cashReceived != null && p.cashReceived >= p.amount && <b className="text-[var(--wa)]">Cambio {fmt(changeFor(p))}</b>}
                    </>}
                  </div>
                ) : (
                  <input className="adm-field" placeholder="Referencia o aprobación (opcional)" maxLength={40} value={r.reference} onChange={(e) => set(i, { reference: e.target.value })} />
                )}
              </div>
            );
          })}
          {rows.length < 6 && <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary" onClick={addRow}><Plus size={15} /> Agregar otro medio de pago</button>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t pt-3">
          <span className={`text-sm font-semibold ${error ? "text-destructive" : "text-[var(--wa)]"}`}>{error ?? `Pagos completos · ${fmt(sum)}`}</span>
          <button className="btn-fire !px-5 !py-3" disabled={!!error || busy} onClick={() => onCharge(fixedTotal == null && clientTip == null ? tip : null, payments, customer)}>
            {busy ? "Guardando…" : fixedTotal == null ? "Cobrar e imprimir" : "Guardar entrega"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
