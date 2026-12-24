import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Maximize2, Undo2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { choiceLines } from "@/lib/menu";
import { menuRowsQuery } from "@/lib/menu-query";
import { nextKitchen, prevKitchen, type KitchenState } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import { beep, deliveryText, minutesSince, BACKUP, useNewIds, usePosCall, useStaffLive, useTick } from "./shared";

const BOARD_KEY = ["pos-kitchen"] as const;
const COLUMNS: { state: KitchenState; title: string; action: string }[] = [
  { state: "pending", title: "Pendiente", action: "Empezar" },
  { state: "preparing", title: "En preparación", action: "Terminar" },
  { state: "done", title: "Terminado", action: "" },
];

/** Kitchen screen (tablet or TV): three columns, a timer per comanda and a sound for new ones. */
export function KitchenPanel() {
  useTick(10_000);
  const call = usePosCall();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: BOARD_KEY,
    queryFn: async () => { const r = await call({ action: "kitchenBoard" }); if (r?.kind !== "board") throw new Error("Sin datos"); return r; },
    refetchInterval: BACKUP,
    refetchIntervalInBackground: true,
  });
  useStaffLive({ orders: [BOARD_KEY], tables: [BOARD_KEY], alerts: [["pos-kitchen-alerts"]] });
  const orders = q.data?.orders ?? [];
  useNewIds(orders.filter((o) => o.kitchen === "pending").map((o) => o.id), () => beep(3));
  const move = useMutation({
    mutationFn: async (v: { o: PosOrder; state: KitchenState }) => call({ action: "setKitchen", id: v.o.id, state: v.state as "pending" | "preparing" | "done" }),
    onSettled: () => qc.invalidateQueries({ queryKey: BOARD_KEY }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo actualizar"),
  });
  // "Ingrediente faltante": the till and the waiters get an alert with sound.
  const [missing, setMissing] = useState(false);
  const [itemId, setItemId] = useState("");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const { data: menuData } = useQuery({ ...menuRowsQuery, enabled: missing });
  const dishes = useMemo(() => (menuData?.menu ?? []).flatMap((c) => c.items.map((i) => ({ id: i.id, name: i.name, cat: c.name }))), [menuData]);
  const alerts = useQuery({
    queryKey: ["pos-kitchen-alerts"],
    queryFn: async () => { const r = await call({ action: "kitchenAlerts" }); if (r?.kind !== "alerts") throw new Error("Sin datos"); return r.alerts; },
    refetchInterval: BACKUP,
  });
  const raise = useMutation({
    mutationFn: async () => call({ action: "kitchenAlert", itemId: itemId || null, label: label.trim() || dishes.find((d) => d.id === itemId)?.name || "", note }),
    onSuccess: () => { toast.success("Aviso enviado a caja y meseros"); setMissing(false); setItemId(""); setLabel(""); setNote(""); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["pos-kitchen-alerts"] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo enviar"),
  });
  const full = () => { const el = document.querySelector(".kds"); if (el && !document.fullscreenElement) void el.requestFullscreen?.(); else void document.exitFullscreen?.(); };

  if (q.isLoading) return <section className="pos-wrap"><p className="py-10 text-center text-muted-foreground">Cargando la cocina…</p></section>;
  if (q.isError) return <section className="pos-wrap"><p className="py-10 text-center text-destructive">{q.error instanceof Error ? q.error.message : "No se pudo cargar la cocina."}</p></section>;

  return (
    <section className="kds">
      <div className="kds-top">
        <h3>Cocina <span>{orders.filter((o) => o.kitchen !== "done").length} en curso</span></h3>
        <div className="flex flex-wrap gap-2">
          <button className="pos-btn danger" onClick={() => setMissing(true)}><AlertTriangle size={14} /> Ingrediente faltante</button>
          <button className="pos-btn" onClick={full}><Maximize2 size={14} /> Pantalla completa</button>
        </div>
      </div>
      {(alerts.data ?? []).length > 0 && <p className="kds-alert-sent"><AlertTriangle size={14} /> Avisos sin ver en caja: {alerts.data!.map((a) => a.label).join(", ")}</p>}
      <Dialog open={missing} onOpenChange={(o) => { if (!raise.isPending) setMissing(o); }}>
        <DialogContent className="bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[var(--amber)]">Ingrediente faltante</DialogTitle>
            <DialogDescription>Caja y meseros reciben el aviso con sonido.</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); raise.mutate(); }}>
            <label className="block text-sm">¿Qué falta?
              <input className="adm-field mt-1" placeholder="Ej. Cebolla, Arroz, Pollo" maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} autoFocus />
            </label>
            <label className="block text-sm">Plato que no se puede preparar (opcional)
              <select className="adm-field mt-1" value={itemId} onChange={(e) => setItemId(e.target.value)}>
                <option value="">— Ninguno en particular —</option>
                {dishes.map((d) => <option key={d.id} value={d.id}>{d.cat} · {d.name}</option>)}
              </select>
            </label>
            <input className="adm-field" placeholder="Nota (opcional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn-fire w-full" disabled={raise.isPending || (!label.trim() && !itemId)}>Enviar aviso</button>
          </form>
        </DialogContent>
      </Dialog>
      <div className="kds-cols">
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.kitchen === col.state);
          return (
            <div key={col.state} className={`kds-col ${col.state}`}>
              <h4>{col.title} <span>{list.length}</span></h4>
              {list.length === 0 && <p className="kds-empty">—</p>}
              {list.map((o) => {
                const since = minutesSince(col.state === "done" ? o.kitchenDoneAt : o.kitchenSentAt);
                const late = col.state !== "done" && since >= 20 ? "late" : col.state !== "done" && since >= 10 ? "warn" : "";
                const next = nextKitchen(o.kitchen), prev = prevKitchen(o.kitchen);
                return (
                  <article key={o.id} className={`kds-card ${late}`}>
                    <header>
                      <b>#{o.code}</b>
                      <span className={`kds-type ${o.delivery}`}>{deliveryText(o).toUpperCase()}{o.round ? ` · R${o.round}` : ""}</span>
                      <span className="kds-time">{since} min</span>
                    </header>
                    <ul>
                      {o.items.map((i, k) => (
                        <li key={k}><b>{i.qty}×</b> {i.name}
                          {choiceLines(i.options).map((x) => <small key={x}>{x}</small>)}
                          {i.note && <small className="note">Nota: {i.note}</small>}
                        </li>
                      ))}
                    </ul>
                    {o.notes && <p className="kds-notes">{o.notes}</p>}
                    <footer>
                      {prev && <button className="pos-btn" aria-label="Volver al estado anterior" onClick={() => move.mutate({ o, state: prev })}><Undo2 size={14} /></button>}
                      {next && <button className={`kds-go ${col.state}`} onClick={() => move.mutate({ o, state: next })}>{col.action}</button>}
                    </footer>
                  </article>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
