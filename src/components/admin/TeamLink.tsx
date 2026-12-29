import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { useBrand } from "@/lib/brand-context";
import { panelAddress, teamInvite } from "@/lib/team-invite";
import { useTenant } from "@/lib/site-context";

const share = (text: string) => `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

/** The one address the whole team uses to come in. What each person sees depends on their account. */
export function TeamLink() {
  const { slug } = useTenant(), { name } = useBrand(), url = panelAddress(slug), [qr, setQr] = useState("");
  useEffect(() => { let on = true; QRCode.toDataURL(url, { margin: 1, width: 260 }).then((x) => { if (on) setQr(x); }).catch(() => undefined); return () => { on = false; }; }, [url]);
  const copy = () => { navigator.clipboard.writeText(url).then(() => toast.success("Link copiado")).catch(() => toast.error("No se pudo copiar. Mantén presionado el link para copiarlo.")); };
  return <article className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-[var(--card2)] p-4">
    <div className="min-w-0 flex-[1_1_260px] space-y-2"><h3 className="text-base">Link para tu equipo</h3>
      <a className="block break-all font-semibold underline underline-offset-4" href={url}>{url.replace(/^https?:\/\//, "")}</a>
      <p className="text-sm text-muted-foreground">Es el mismo para todos. Cada persona entra con su correo y su contraseña, y ve solo lo de su rol.</p>
      <div className="flex flex-wrap gap-2 pt-1"><button type="button" className="btn-fire sm" onClick={copy}><Copy size={16} /> Copiar link</button><a className="btn-ghost sm" target="_blank" rel="noopener noreferrer" href={share(teamInvite({ restaurant: name, url }))}><MessageCircle size={16} /> Enviar por WhatsApp</a></div></div>
    {qr && <figure className="mx-auto grid justify-items-center gap-1 sm:mx-0"><img src={qr} alt="Código QR para entrar al panel" width={120} height={120} className="rounded-lg bg-white p-1" /><figcaption className="text-xs text-muted-foreground">Escanéalo con el celular</figcaption></figure>}
  </article>;
}
/** Sends one person their way in. The password is never part of the message. */
export function SendAccess({ who, className = "btn-ghost" }: { who: { name: string; email: string; role: string; waiting?: boolean }; className?: string }) {
  const { slug } = useTenant(), { name } = useBrand();
  return <a className={className} target="_blank" rel="noopener noreferrer" href={share(teamInvite({ restaurant: name, url: panelAddress(slug), who }))}><MessageCircle size={15} /> Enviar acceso por WhatsApp</a>;
}
