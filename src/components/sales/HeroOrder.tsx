import { useState } from "react";
import { Check, CheckCheck, Minus, Plus, Send, Wifi } from "lucide-react";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { samplePrice } from "@/templates/registry";
import { money } from "@/lib/money";
import { useSales } from "./context";

const PHOTOS = ["/t/brasa-a.webp", "/t/d/brasa-costillas-bbq.webp", "/t/brasa-c.webp"];
/** The product in one glance: what the guest taps on the phone is what the restaurant reads on WhatsApp. */
export function HeroOrder() {
  const { t, currency } = useSales(), h = t.hero;
  const [n, setN] = useState([1, 0, 1]), [sent, setSent] = useState(false);
  const list = h.dishes.map(([name, note, cop], i) => ({ name: name!, note: note!, price: samplePrice(Number(cop), currency), qty: n[i] ?? 0 }));
  const total = list.reduce((s, d) => s + d.price * d.qty, 0), add = (i: number, k: number) => { setSent(false); setN(n.map((x, j) => (j === i ? Math.max(0, Math.min(9, x + k)) : x))); };
  return (
    <div className="ho">
      <div className="ho-phone ap-phone" data-speed="-0.05"><i className="ap-btn l1" aria-hidden /><i className="ap-btn l2" aria-hidden /><i className="ap-btn l3" aria-hidden /><i className="ap-btn r1" aria-hidden />
        <div className="ho-screen ap-screen">
          <div className="ap-bar" aria-hidden><span>9:41</span><i /><span><Wifi size={15} /></span></div>
          <div className="ho-head"><b>{h.shop}</b><span>{h.table}</span></div>
          <p className="ho-try">{h.try}</p>
          {list.map((d, i) => (
            <div key={i} className={`ho-dish ${d.qty ? "on" : ""}`}><img src={PHOTOS[i]} alt="" width={64} height={64} /><div><b>{d.name}</b><span>{money(d.price, currency)}</span></div>
              <div className="ho-qty">{d.qty > 0 && <><button type="button" aria-label={`- ${d.name}`} onClick={() => add(i, -1)}><Minus size={15} /></button><b aria-live="polite">{d.qty}</b></>}<button type="button" className="p" aria-label={`+ ${d.name}`} onClick={() => add(i, 1)}><Plus size={15} /></button></div></div>
          ))}
          <button type="button" className="ho-send" disabled={!total} onClick={() => (sent ? (setSent(false), setN([0, 0, 0])) : setSent(true))}>{sent ? <><Check size={17} /> {h.again}</> : <><Send size={16} /> {total ? `${h.send} · ${money(total, currency)}` : h.empty}</>}</button>
        </div>
      </div>
      <div className={`ho-wa ${sent ? "sent" : ""}`} data-speed="0.07">
        <div className="ho-wa-top"><WhatsAppIcon size={18} /> <b>WhatsApp</b><span>{h.now}</span></div>
        <div className="ho-msg" aria-live="polite">
          <b>*{h.ticket} · {h.table}*</b>
          {list.filter((d) => d.qty).map((d) => <p key={d.name}><span>{d.qty} x {d.name}</span><span>{money(d.price * d.qty, currency)}</span><small>{d.note}</small></p>)}
          {!total && <p><small>{h.empty}</small></p>}
          <p className="ho-total"><span>{h.total}</span><span>{money(total, currency)}</span></p>
          <i>{sent ? <>{h.sent} <CheckCheck size={15} /></> : "…"}</i>
        </div>
      </div>
    </div>
  );
}
