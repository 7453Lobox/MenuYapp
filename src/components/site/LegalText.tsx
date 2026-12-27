import { Fragment } from "react";
import { legalBlocks, legalParts } from "@/lib/legal";

const Line = ({ v, base }: { v: string; base: string }) => legalParts(v).map((p, i) => <Fragment key={i}>{p.t === "b" ? <b>{p.v}</b> : p.t === "a" ? <a href={p.href.startsWith("/") ? base + p.href : p.href} {...(/^(\/|mailto:)/.test(p.href) ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{p.v}</a> : p.v}</Fragment>);
/** Draws a legal text; React renders the parts, so no HTML is ever injected. */
export function LegalText({ text, base = "" }: { text: string; base?: string }) {
  return legalBlocks(text).map((b, i) => (b.t === "h" ? <h2 key={i}>{b.v}</h2> : b.t === "p" ? <p key={i}><Line v={b.v} base={base} /></p> : <ul key={i}>{b.v.map((x, j) => <li key={j}><Line v={x} base={base} /></li>)}</ul>));
}
