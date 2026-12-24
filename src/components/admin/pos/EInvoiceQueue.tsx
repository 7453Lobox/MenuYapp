import { useState } from "react";
import { toast } from "sonner";
import { FileWarning, RefreshCw } from "lucide-react";
import type { EInvoiceInfo } from "@/lib/einvoice";
import type { EInvoiceRow } from "@/lib/einvoice.server";
import { Pill, ago, usePosCall } from "./shared";

/** Status of a receipt's electronic invoice (Facturación module). */
export function EInvoicePill({ e }: { e: EInvoiceInfo | null | undefined }) {
  if (!e || e.status === "cancelled") return null;
  if (e.credit === "issued") return <Pill tone="muted">Nota crédito {e.creditNumber}</Pill>;
  if (e.credit) return <Pill tone="amber">Nota crédito pendiente</Pill>;
  if (e.status === "issued") return <Pill tone="green">FE {e.number}</Pill>;
  return <Pill tone={e.status === "rejected" ? "red" : "amber"}>{e.status === "rejected" ? "FE rechazada" : "FE pendiente"}</Pill>;
}

/** Till: invoices that did not reach the DIAN yet (and credit notes of voided receipts), with "Reintentar". */
export function EInvoiceQueue({ rows, onChange }: { rows: EInvoiceRow[]; onChange: () => void }) {
  const call = usePosCall();
  const [busy, setBusy] = useState<string | null>(null);
  if (!rows.length) return null;
  const retry = async (id: string) => {
    setBusy(id);
    try {
      const r = await call({ action: "einvoiceRetry", id });
      const still = r?.kind === "einvoices" ? r.einvoices.find((x) => x.id === id) : null;
      if (!still) toast.success("Factura enviada a la DIAN");
      else toast.error(still.credit ? still.creditError || "La nota crédito sigue pendiente" : still.error || "Sigue pendiente");
      onChange();
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo reintentar"); } finally { setBusy(null); }
  };
  return (
    <section className="einv-queue" aria-label="Facturas electrónicas pendientes">
      <h3><FileWarning size={17} /> Facturas electrónicas por enviar ({rows.length})</h3>
      <p>Se reintentan solas cada pocos minutos. Si una fue rechazada, revisa el motivo (datos del cliente o configuración) y reintenta.</p>
      <ul>
        {rows.map((r) => {
          const credit = r.status === "issued" && !!r.credit;
          return (
            <li key={r.id}>
              <div>
                <b>{credit ? `Nota crédito de ${r.number}` : r.reference}</b>
                <span>{r.customer || "Consumidor final"} · {ago(r.createdAt)} · {credit ? (r.credit === "rejected" ? "rechazada" : "pendiente") : r.status === "rejected" ? "rechazada" : `pendiente${r.attempts ? ` (${r.attempts} intentos)` : ""}`}</span>
                {(credit ? r.creditError : r.error) && <small>{credit ? r.creditError : r.error}</small>}
              </div>
              <button className="pos-btn" disabled={busy === r.id} onClick={() => void retry(r.id)}><RefreshCw size={14} className={busy === r.id ? "animate-spin" : ""} /> Reintentar</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
