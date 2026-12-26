import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Copy, Download, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { payName, useLang, type UiKey } from "@/i18n/site";
import { orderPay } from "@/lib/diner-pay.functions";
import { fmt } from "@/lib/money";

/** Where the customer pays the order just sent: account and QR, link, or the restaurant's own checkout. */
export function PayBox({ token, code, wa }: { token: string; code: string; wa: string }) {
  const { t, lang } = useLang();
  const { data: p } = useQuery({ queryKey: ["order-pay", token], queryFn: () => orderPay({ data: { token } }), refetchOnWindowFocus: true });
  if (!p) return null;
  if (p.paid) return <p className="paybox ok" role="status"><CheckCircle2 size={20} /> {t("payOk")} · {fmt(p.total)}</p>;
  const copy = (v: string) => { navigator.clipboard.writeText(v).then(() => toast.success(t("payCopied"))).catch(() => toast.error(v)); };
  const proof = () => { const u = new URL(wa); u.searchParams.set("text", `Pedido #${code}: te envío el comprobante de pago por ${fmt(p.total)} (${p.name}).`); return u.href; };
  const key = p.name === "Bre-B" || p.name === "Pix";
  return (
    <section className="paybox" aria-label={t("payTitle", { x: payName(lang, p.name) })}>
      <h3>{t("payTitle", { x: payName(lang, p.name) })}</h3>
      <div className="paybox-total"><b>{fmt(p.total)}</b>{p.kind !== "wompi" && p.kind !== "local" && <button type="button" onClick={() => copy(String(p.total))} aria-label={`${t("payCopy")} ${fmt(p.total)}`}><Copy size={16} /></button>}</div>
      {p.qr && <img src={p.qr} alt={`QR ${p.name}`} />}
      {p.lines.length > 0 && <dl>{p.lines.map((l) => <div key={l.key}><dt>{t(l.key === "number" && key ? "pf_key" : `pf_${l.key}` as UiKey)}</dt><dd>{l.value}{(l.key === "number" || l.key === "doc") && <button type="button" onClick={() => copy(l.value)} aria-label={`${t("payCopy")} ${l.value}`}><Copy size={16} /></button>}</dd></div>)}</dl>}
      {p.note && <p>{p.note}</p>}
      {/* Same tab for the checkout: it comes back to this page. */}
      {p.kind === "wompi" && <><a className="btn-fire" href={p.url}>{t("payGo")} <ExternalLink size={16} /></a><small>{t("payWompi")}</small></>}
      {p.kind === "link" && <><a className="btn-fire" href={p.url} target="_blank" rel="noopener noreferrer">{t("payGo")} <ExternalLink size={16} /></a><small>{t("payLink")}</small></>}
      {(p.kind === "account" || p.kind === "link") && <div className="paybox-row">{p.qr && <a className="btn-ghost sm" href={p.qr} download="qr.png"><Download size={15} /> {t("paySaveQr")}</a>}<a className="btn-ghost sm" href={proof()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={15} /> {t("payProof")}</a></div>}
    </section>
  );
}
