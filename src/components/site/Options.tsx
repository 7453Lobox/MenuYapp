import { fmt } from "@/lib/money";
import type { MenuItem, OptionGroup } from "@/lib/menu";
import { useLang } from "@/i18n/site";
import { playClickSound } from "@/lib/sfx";

export type Chosen = Record<string, string[]>;
export const startChoice = (i: MenuItem, given: Chosen = {}): Chosen =>
  Object.fromEntries(i.options.map((g) => {
    if (given[g.id]) return [g.id, given[g.id]!];
    const free = g.choices.filter((c) => !c.soldOut);
    // The first size is ready to add; anything else is the customer's decision, unless there is only one possibility.
    return [g.id, g.kind === "size" ? (free[0] ? [free[0].id] : []) : g.min === 1 && g.max === 1 && free.length === 1 ? [free[0]!.id] : []];
  }));
export const chosenList = (c: Chosen) => Object.entries(c).flatMap(([g, ids]) => ids.map((id) => ({ g, id })));
export function toggleChoice(c: Chosen, g: OptionGroup, id: string): Chosen {
  const now = c[g.id] ?? [], single = g.kind === "size" || g.max === 1;
  if (single) return { ...c, [g.id]: now[0] === id && g.kind !== "size" && g.min === 0 ? [] : [id] };
  if (now.includes(id)) return { ...c, [g.id]: now.filter((x) => x !== id) };
  return now.length >= g.max ? c : { ...c, [g.id]: [...now, id] };
}

/** The choices of a dish: sizes, sides, extras… Used by the dish sheet, the combo cards and the waiter. */
export function Options({ item, value, onChange, missing, kind = "sheet" }: { item: MenuItem; value: Chosen; onChange: (c: Chosen) => void; missing?: string; kind?: "sheet" | "card" }) {
  const { t } = useLang();
  return <>
    {item.options.map((g) => {
      const ids = value[g.id] ?? [], size = g.kind === "size", many = !size && g.max > 1;
      const hint = size || (g.min > 0 && g.max === 1) ? t("required") : g.min > 0 ? t("pickN", { n: g.min === g.max ? g.min : `${g.min}–${g.max}` }) : g.max > 1 ? `${t("optional")} · ${t("upTo", { n: g.max })}` : t("optional");
      const buttons = g.choices.map((c) => {
        const on = ids.includes(c.id);
        return <button key={c.id} type="button" role={many ? "checkbox" : "radio"} aria-checked={on} disabled={!!c.soldOut || (many && !on && ids.length >= g.max)} className={`${kind === "sheet" && !size ? "chip" : ""} ${on ? "on" : ""}`}
          onClick={() => { playClickSound(); onChange(toggleChoice(value, g, c.id)); }}>
          {c.name}{c.soldOut ? ` · ${t("soldOut")}` : size ? ` · ${fmt(c.price)}` : c.price ? <em> +{fmt(c.price)}</em> : ""}
        </button>;
      });
      return kind === "card"
        ? <div key={g.id} role={many ? "group" : "radiogroup"} aria-label={g.name}><div className={`exec-lbl ${missing === g.id ? "bad" : ""}`}>{g.name} <small>{hint}</small></div><div className="exec-chips">{buttons}</div></div>
        : <fieldset key={g.id} className={`opt ${missing === g.id ? "bad" : ""}`} data-group={g.id}><legend>{g.name} <span>{hint}</span></legend><div className={size ? "seg wrap" : "chips"} role={many ? "group" : "radiogroup"} aria-label={g.name}>{buttons}</div></fieldset>;
    })}
  </>;
}
