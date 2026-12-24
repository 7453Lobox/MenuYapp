import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bike, Check, ChefHat } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmt } from "@/lib/money";
import { PAY_LABEL, PAY_METHODS, type PayMethod, type SessionSummary } from "@/lib/pos";
import type { KitchenAlert } from "@/lib/pos.server";
import { beep, clock, usePosCall } from "./shared";

/** Liquidar domiciliario: every delivery being settled, how it was paid and the cash to receive. */
export function SettleDialog({ courierId, onClose, onConfirm, busy }: { courierId: string | null; onClose: () => void; onConfirm: (id: string) => void; busy: boolean }) {
  const call = usePosCall();
  const q = useQuery({
    queryKey: ["pos-settle", courierId],
    enabled: !!courierId,
    queryFn: async () => { const r = await call({ action: "settlePreview", courierId: courierId! }); if (r?.kind !== "settlePreview") throw new Error("Sin datos"); return r; },
  });
  const d = q.data;
  const byMethod = new Map<PayMethod, number>();
  for (const r of d?.rows ?? []) for (const p of r.payments) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);
  const unbilled = (d?.rows ?? []).filter((r) => r.unbilled);
  return (
    <Dialog open={!!courierId} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-[var(--amber)]"><Bike size={18} className="mr-1 inline" /> Liquidar {d?.courier ?? "domiciliario"}</DialogTitle>
          <DialogDescription>Revisa los domicilios y recibe el efectivo.</DialogDescription>
        </DialogHeader>
        {q.isLoading ? <p className="text-sm text-muted-foreground">Cargando…</p> : q.isError || !d ? <p className="text-sm text-destructive">No se pudo cargar la liquidación.</p> : (
          <div className="space-y-3 text-sm">
            {d.rows.length === 0 ? <p className="text-muted-foreground">No tiene entregas por liquidar.</p> : (
              <div className="settle-list">
                {d.rows.map((r) => (
                  <div key={r.id} className="settle-row">
                    <div className="min-w-0"><b>#{r.code}</b> <span className="text-muted-foreground">{r.customer}</span>
                      <small>{r.deliveredAt ? `Entregado ${clock(r.deliveredAt)}` : ""}{r.unbilled ? " · sin facturar" : ""}</small></div>
                    <div className="text-right">
                      {r.unbilled
                        ? <span className="text-destructive">{r.collected ? `${PAY_LABEL[r.collected.method]} ${fmt(r.collected.amount)}` : fmt(r.total)}</span>
                        : r.payments.map((p, i) => <div key={i}>{PAY_LABEL[p.method]} <b>{fmt(p.amount)}</b></div>)}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {byMethod.size > 0 && <div className="space-y-1 rounded-xl border bg-[var(--card2)] p-3">
              {PAY_METHODS.filter((m) => byMethod.get(m)).map((m) => <div key={m} className="flex justify-between"><span>{PAY_LABEL[m]}</span><b>{fmt(byMethod.get(m)!)}</b></div>)}
              <div className="flex justify-between border-t pt-1 text-base"><span className="font-bold">Efectivo a recibir</span><b>{fmt(d.cash)}</b></div>
            </div>}
            {unbilled.length > 0 && <p className="text-destructive">Factura primero {unbilled.map((r) => `#${r.code}`).join(", ")}: el domiciliario ya lo cobró.</p>}
            <button className="btn-fire w-full" disabled={busy || !d.rows.length || unbilled.length > 0} onClick={() => onConfirm(courierId!)}>
              {d.cash ? `Recibí ${fmt(d.cash)} · liquidar e imprimir` : "Liquidar e imprimir"}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Where the "sin liquidar en domiciliarios" amount comes from, delivery by delivery. */
export function PendingLogDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const call = usePosCall();
  const q = useQuery({
    queryKey: ["pos-pending-log"],
    enabled: open,
    queryFn: async () => { const r = await call({ action: "pendingCourierLog" }); if (r?.kind !== "pendingLog") throw new Error("Sin datos"); return r; },
  });
  const rows = q.data?.rows ?? [];
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-[var(--amber)]">Efectivo sin liquidar</DialogTitle>
          <DialogDescription>Domicilios de esta caja que el domiciliario cobra en efectivo y aún no ha entregado.</DialogDescription>
        </DialogHeader>
        {q.isLoading ? <p className="text-sm text-muted-foreground">Cargando…</p> : rows.length === 0 ? <p className="text-sm text-muted-foreground">No hay efectivo pendiente.</p> : (
          <div className="settle-list text-sm">
            {rows.map((r, i) => (
              <div key={i} className="settle-row">
                <div className="min-w-0"><b>#{r.code}</b> <span className="text-muted-foreground">{r.customer}</span>
                  <small>{r.receipt} · {clock(r.billedAt)} · {r.courier || "sin domiciliario"} · {r.deliveredAt ? `entregado ${clock(r.deliveredAt)}` : "aún no entregado"}</small></div>
                <b>{fmt(r.amount)}</b>
              </div>
            ))}
            <div className="flex justify-between pt-2 text-base"><span className="font-bold">Total</span><b>{fmt(rows.reduce((s, r) => s + r.amount, 0))}</b></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Tip detail for the cash close. */
export function TipsDetail({ s }: { s: SessionSummary }) {
  const [open, setOpen] = useState(false);
  if (!s.tips) return <div className="flex justify-between"><span>Propinas</span><b>{fmt(0)}</b></div>;
  return (
    <div>
      <button type="button" className="flex w-full justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="underline decoration-dotted">Propinas ({s.tipList.length})</span><b>{fmt(s.tips)}</b>
      </button>
      <div className="pl-3 text-xs text-muted-foreground">
        <div className="flex justify-between"><span>Elegidas por el cliente en la web</span><span>{fmt(s.tipsClient)}</span></div>
        <div className="flex justify-between"><span>Registradas en caja</span><span>{fmt(s.tipsCashier)}</span></div>
        {open && s.tipList.map((t, i) => <div key={i} className="flex justify-between gap-2"><span className="truncate">{t.receipt} · {t.label}</span><span>{fmt(t.amount)}</span></div>)}
      </div>
    </div>
  );
}

/**
 * "Ingrediente faltante" alerts from the kitchen. Sounds when a new one arrives.
 * The till can dismiss it and mark the dish sold out; waiters only see it.
 */
export function KitchenAlerts({ alerts, onSee, busy }: { alerts: KitchenAlert[]; onSee?: ((id: string, soldOut: boolean) => void) | undefined; busy?: boolean | undefined }) {
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(alerts.map((a) => a.id));
    if (known.current && alerts.some((a) => !known.current!.has(a.id))) beep(3);
    known.current = ids;
  }, [alerts]);
  if (!alerts.length) return null;
  // Waiters only need to know what is missing: one line, no buttons.
  if (!onSee) {
    const labels = [...new Set(alerts.map((a) => a.label))];
    return <div className="kitchen-alerts compact" role="alert"><AlertTriangle size={18} /><span>Cocina avisa que falta: <b>{labels.join(", ")}</b>. No lo ofrezcas.</span></div>;
  }
  return (
    <div className="kitchen-alerts" role="alert">
      {alerts.map((a) => (
        <div key={a.id} className="kitchen-alert">
          <AlertTriangle size={20} />
          <div className="min-w-0 flex-1">
            <b>Falta: {a.label}</b>
            <small><ChefHat size={12} className="inline" /> {a.by || "Cocina"} · {clock(a.at)}{a.note ? ` · ${a.note}` : ""}</small>
          </div>
          {onSee && <div className="flex flex-wrap gap-1.5">
            {a.itemId && <button className="pos-btn danger" disabled={busy} onClick={() => onSee(a.id, true)}>Marcar agotado</button>}
            <button className="pos-btn" disabled={busy} onClick={() => onSee(a.id, false)}><Check size={14} /> Visto</button>
          </div>}
        </div>
      ))}
    </div>
  );
}
