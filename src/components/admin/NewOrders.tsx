import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Check, ChefHat, ChevronDown, Phone, XCircle } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { fullPhone } from "@/lib/country";
import { choiceLines } from "@/lib/menu";
import { fmt, local } from "@/lib/money";
import type { PosOrder } from "@/lib/pos.server";
import { ago, BACKUP, beep, deliveryText, minutesSince, useNewIds, usePosCall, useStaffLive, useTick } from "./pos/shared";

const KEY = ["pos-incoming"] as const;
/** While a recent order has no answer, the sound repeats. */
const REPEAT = 30_000, RECENT = 60;

/**
 * Orders from the menu that nobody has answered. It is above every section of the panel, with or without the Caja module,
 * and an order only leaves it when somebody accepts or cancels it: an order can never get lost.
 */
export function NewOrders() {
  useTick(20_000);
  const call = usePosCall(), qc = useQueryClient(), [all, setAll] = useState(false), [open, setOpen] = useState<string | null>(null), [cancelling, setCancelling] = useState<PosOrder | null>(null);
  const q = useQuery({
    queryKey: KEY, refetchInterval: BACKUP, refetchIntervalInBackground: true,
    queryFn: async () => { const r = await call({ action: "incoming" }); if (r?.kind !== "incoming") throw new Error("Sin datos"); return r; },
  });
  useStaffLive({ orders: [KEY] });
  const orders = q.data?.orders ?? [], n = orders.length, ringing = orders.some((o) => minutesSince(o.createdAt) < RECENT);
  useNewIds(q.data ? orders.map((o) => o.id) : undefined, () => beep(4));
  useEffect(() => { if (!ringing) return; const t = setInterval(() => beep(2), REPEAT); return () => clearInterval(t); }, [ringing]);
  // The tab of the browser says it too, for whoever is on another page.
  useEffect(() => {
    if (!n) return;
    const was = document.title, set = `(${n}) Pedido${n === 1 ? " nuevo" : "s nuevos"}`;
    document.title = set;
    return () => { if (document.title === set) document.title = was; };
  }, [n]);
  const refresh = () => { for (const k of ["pos-incoming", "pos-queue", "pos-kitchen", "dashboard-orders"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const act = useMutation({
    mutationFn: async (v: { o: PosOrder; do: "accept" | "kitchen" | "cancel" }) => {
      if (v.do === "cancel") { await call({ action: "cancel", id: v.o.id, reason: "No lo aceptó el restaurante" }); return `#${v.o.code} cancelado`; }
      await call({ action: "receive", code: v.o.code });
      if (v.do === "kitchen") await call({ action: "sendKitchen", id: v.o.id });
      return v.do === "kitchen" ? `#${v.o.code} aceptado y en la pantalla de cocina${q.data?.paper ? ". Si la usas en papel, imprime la comanda en Caja" : ""}` : `#${v.o.code} aceptado`;
    },
    onSuccess: (m) => { toast.success(m); setCancelling(null); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
    onSettled: refresh,
  });
  if (!n) return null;
  const shown = all ? orders : orders.slice(0, 5);
  return (
    <section className="nw" aria-label="Pedidos nuevos">
      <header><span className="nw-bell"><BellRing size={21} /></span><div><h2 role="status">{n === 1 ? "1 pedido nuevo sin responder" : `${n} pedidos nuevos sin responder`}</h2><p>Se quedan aquí hasta que los aceptes o los canceles.</p></div></header>
      <ul>{shown.map((o) => {
        const items = o.items.map((i) => `${i.qty} ${i.name}`).join(", "), late = minutesSince(o.createdAt) >= 10;
        return <li key={o.id}>
          <button type="button" className="nw-main" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>
            <b className="nw-code">#{o.code}</b><span className="nw-who"><b>{o.customerName}</b><span>{deliveryText(o)}, {items}</span><small className={late ? "late" : ""}>{ago(o.createdAt)}{o.online ? ". Ya pagó en línea" : ""}</small></span><strong>{fmt(o.subtotal + o.tip)}</strong><ChevronDown size={18} className={open === o.id ? "rotate-180" : ""} />
          </button>
          {open === o.id && <div className="nw-more"><ul>{o.items.map((i) => <li key={i.id}><b>{i.qty} ×</b> {i.name} <span>{fmt(i.total)}</span>{choiceLines(i.options).map((x) => <small key={x}>{x}</small>)}{i.note && <small>Nota: {i.note}</small>}</li>)}</ul>
            {o.address && <p><b>Dirección:</b> {o.address}</p>}<p><b>Pago:</b> {o.payment}{o.cashWith ? ` (paga con ${o.cashWith})` : ""}</p>{o.tip > 0 && <p><b>Propina:</b> {fmt(o.tip)}</p>}{o.notes && <p><b>Notas:</b> {o.notes}</p>}</div>}
          <div className="nw-acts">
            {q.data?.screen && <button type="button" className="nw-ok" disabled={act.isPending} onClick={() => act.mutate({ o, do: "kitchen" })}><ChefHat size={17} /> Aceptar y enviar a cocina</button>}
            <button type="button" className={q.data?.screen ? "" : "nw-ok"} disabled={act.isPending} onClick={() => act.mutate({ o, do: "accept" })}><Check size={17} /> {q.data?.screen ? "Solo aceptar" : "Aceptar"}</button>
            <a href={`https://wa.me/${fullPhone(o.phone, local().country)}?text=${encodeURIComponent(`Hola ${o.customerName}, te escribimos por tu pedido #${o.code}.`)}`} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={16} /> Escribirle</a>
            <a href={`tel:${o.phone}`}><Phone size={16} /> Llamar</a>
            <button type="button" className="bad" disabled={act.isPending} onClick={() => setCancelling(o)}><XCircle size={16} /> Cancelar</button>
          </div>
        </li>; })}</ul>
      {n > 5 && <button type="button" className="nw-all" onClick={() => setAll(!all)}>{all ? "Ver menos" : `Ver los ${n}`}</button>}
      <ConfirmDialog open={!!cancelling} title={`¿Cancelar el pedido #${cancelling?.code ?? ""}?`} text="El cliente verá en su teléfono que fue cancelado." confirmLabel="Cancelar pedido" onCancel={() => setCancelling(null)} onConfirm={() => { if (cancelling) act.mutate({ o: cancelling, do: "cancel" }); }} />
    </section>
  );
}
