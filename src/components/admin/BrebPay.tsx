import { Copy, Download } from "lucide-react";
import { toast } from "sonner";
import type { ProviderAccount } from "@/lib/provider";

/** How to pay with Bre-B: scan the QR from another screen, or copy the key when paying from this same phone. */
export function BrebPay({ a }: { a: ProviderAccount }) {
  if (!a.number) return null;
  const copy = () => { navigator.clipboard.writeText(a.number).then(() => toast.success("Llave copiada")).catch(() => toast.error("No se pudo copiar. Mantén presionada la llave para copiarla.")); };
  return <div className="breb">{a.qr && <img src={a.qr} alt={`Código QR de Bre-B, llave ${a.number}`} />}<div>
    <p>Llave Bre-B</p><strong>{a.number}</strong>{a.holder && <p>A nombre de {a.holder}</p>}
    <p>{a.qr ? "Escanea el QR con la app de tu banco, o copia la llave y envía el valor exacto." : "Copia la llave en la app de tu banco y envía el valor exacto."}</p>
    <span><button type="button" className="btn-ghost sm" onClick={copy}><Copy size={16} /> Copiar llave</button>{a.qr && <a className="btn-ghost sm" href={a.qr} download="qr-bre-b.png"><Download size={16} /> Guardar QR</a>}</span></div></div>;
}
