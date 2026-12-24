import { Clock3, MapPin, MessageCircle } from "lucide-react";
import { useBrand } from "@/lib/brand-context";
import type { PublicState } from "@/lib/service";

/** A covered dish: steaming while the site is being improved, cold when it closed. */
function Dish({ cold }: { cold: boolean }) {
  return (
    <svg className={`cl-wok ${cold ? "cold" : ""}`} viewBox="0 0 240 190" aria-hidden>
      <g fill="none" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
        {!cold && <g className="cl-steam"><path d="M86 52c-13-13 13-18 0-34" /><path d="M120 46c-13-13 13-18 0-34" /><path d="M154 52c-13-13 13-18 0-34" /></g>}
        <path d="M44 138c4-98 148-98 152 0z" /><path d="M22 158h196" /><circle cx="120" cy="66" r="7" />
      </g>
    </svg>
  );
}

/** Whole-page notice: the site is in maintenance, or it was closed for good. `preview` draws it inside the panel. */
export function ClosedPage({ state, title, text, preview = false }: { state: Exclude<PublicState, "open">; title: string; text: string; preview?: boolean }) {
  const { name, logoSrc, address, city, info, whatsapp } = useBrand();
  const closed = state === "closed";
  const Tag = preview ? "div" : "main";
  return (
    <Tag className={`cl-page pattern ${preview ? "preview" : ""}`}>
      <div className="cl-card">
        {logoSrc ? <img className="cl-logo" src={logoSrc} alt={name} width={104} height={104} /> : <b className="cl-name">{name}</b>}
        <Dish cold={closed} />
        <span className="eyebrow">{closed ? "Página cerrada" : "Sitio en mantenimiento"}</span>
        <h1>{closed ? "Esta página ya cerró" : title}</h1>
        <p>{closed ? `La página de ${name} ya no está disponible. Gracias por habernos acompañado.` : text}</p>
        {!closed && whatsapp && <>
          <a className="btn-wa" href={info.wa()} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} /> Pedir por WhatsApp</a>
          <ul><li><Clock3 size={15} /> {info.hours}</li><li><MapPin size={15} /> {[address, city].filter(Boolean).join(", ")}</li></ul>
        </>}
      </div>
    </Tag>
  );
}
