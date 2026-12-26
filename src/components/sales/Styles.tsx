import { variantsOf } from "@/templates/design";
import type { TemplateId } from "@/templates/registry";

/** The six styles of a category. With `onPick` they are chosen; without it each one opens its live demo. */
export function Styles({ tpl, now, onPick }: { tpl: TemplateId; now?: string; onPick?: (id: string) => void }) {
  return <ul className="sl-styles">{variantsOf(tpl).map((v) => { const inside = <><img src={`/t/v/${v.id}.webp`} alt="" width={300} height={420} loading="lazy" /><span>{v.name}</span></>; return <li key={v.id}>{onPick ? <button type="button" aria-pressed={now === v.id} className={now === v.id ? "on" : ""} onClick={() => onPick(v.id)}>{inside}</button> : <a href={`/demo/${tpl}?ver=${v.id}`} target="_blank" rel="noopener">{inside}</a>}</li>; })}</ul>;
}
