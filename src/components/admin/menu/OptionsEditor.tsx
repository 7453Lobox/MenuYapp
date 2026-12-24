import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { MoneyInput } from "@/components/admin/MoneyInput";
import type { Choice, OptionGroup } from "@/lib/menu";
import { uid } from "@/lib/uid";

const id = () => uid().slice(0, 8);
const choice = (name = "", price = 0): Choice => ({ id: id(), name, price });
export const move = <T,>(list: T[], at: number, by: number): T[] => { const to = at + by; if (to < 0 || to >= list.length) return list; const x = [...list]; [x[at], x[to]] = [x[to]!, x[at]!]; return x; };
/** The usual cases, ready to fill in. */
const PRESETS: { label: string; help: string; make: (price: number) => OptionGroup }[] = [
  { label: "Tamaños", help: "Cada tamaño con su precio", make: (p) => ({ id: id(), name: "Tamaño", kind: "size", min: 1, max: 1, choices: [choice("Personal", p), choice("Grande", p)] }) },
  { label: "Elige uno", help: "Acompañante, término, sabor…", make: () => ({ id: id(), name: "Acompañante", kind: "choice", min: 1, max: 1, choices: [choice(), choice()] }) },
  { label: "Extras con costo", help: "Queso, tocineta, adiciones…", make: () => ({ id: id(), name: "Extras", kind: "choice", min: 0, max: 5, choices: [choice()] }) },
  { label: "Quitar ingredientes", help: "Sin cebolla, sin salsa…", make: () => ({ id: id(), name: "Quitar", kind: "choice", min: 0, max: 5, choices: [choice("Sin cebolla")] }) },
];

/** Sizes, sides and extras of one dish. The customer sees them in this order. */
export function OptionsEditor({ value, onChange, price, copyFrom }: { value: OptionGroup[]; onChange: (g: OptionGroup[]) => void; price: number; copyFrom: { id: string; name: string; options: OptionGroup[] }[] }) {
  const set = (k: number, patch: Partial<OptionGroup>) => onChange(value.map((g, i) => (i === k ? { ...g, ...patch } : g)));
  const setChoice = (k: number, c: number, patch: Partial<Choice>) => set(k, { choices: value[k]!.choices.map((x, i) => (i === c ? { ...x, ...patch } : x)) });
  const hasSize = value.some((g) => g.kind === "size");
  return (
    <div className="grid gap-3">
      {value.map((g, k) => {
        const size = g.kind === "size";
        return (
          <fieldset key={g.id} className="ed-group">
            <div className="flex items-center gap-2">
              <input className="adm-field font-semibold" aria-label="Nombre del grupo" placeholder="Nombre del grupo" maxLength={40} value={g.name} onChange={(e) => set(k, { name: e.target.value })} />
              <button type="button" className="ed-ico" aria-label="Subir grupo" disabled={!k} onClick={() => onChange(move(value, k, -1))}><ArrowUp size={16} /></button>
              <button type="button" className="ed-ico" aria-label="Bajar grupo" disabled={k === value.length - 1} onClick={() => onChange(move(value, k, 1))}><ArrowDown size={16} /></button>
              <button type="button" className="ed-ico risk" aria-label={`Quitar ${g.name || "grupo"}`} onClick={() => onChange(value.filter((_, i) => i !== k))}><Trash2 size={16} /></button>
            </div>
            {size ? <p className="ed-help">El precio del tamaño reemplaza el precio del plato.</p> : (
              <div className="ed-rule">
                <label>Mínimo<input type="number" min={0} max={10} className="adm-field" value={g.min} onChange={(e) => set(k, { min: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })} /></label>
                <label>Máximo<input type="number" min={1} max={20} className="adm-field" value={g.max} onChange={(e) => set(k, { max: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} /></label>
                <p className="ed-help">{g.min === 0 ? `Opcional, hasta ${g.max}.` : g.min === g.max ? `Obligatorio: elige ${g.min}.` : `Obligatorio: entre ${g.min} y ${g.max}.`}</p>
              </div>
            )}
            <ul className="grid gap-2">
              {g.choices.map((c, n) => (
                <li key={c.id} className="ed-choice">
                  <input className="adm-field" aria-label="Opción" placeholder={size ? "Ej: Grande" : "Ej: Papa criolla"} maxLength={60} value={c.name} onChange={(e) => setChoice(k, n, { name: e.target.value })} />
                  <MoneyInput aria-label={size ? "Precio" : "Costo adicional"} placeholder={size ? "Precio" : "+ 0"} value={c.price || (size ? c.price : null)} onChange={(v) => setChoice(k, n, { price: v ?? 0 })} />
                  {size && <MoneyInput aria-label="Costo de insumos" placeholder="Costo" value={c.cost} onChange={(v) => setChoice(k, n, { cost: v ?? undefined })} />}
                  <button type="button" className={`ed-stock ${c.soldOut ? "out" : ""}`} aria-pressed={!!c.soldOut} onClick={() => setChoice(k, n, { soldOut: !c.soldOut })}>{c.soldOut ? "Agotado" : "Hay"}</button>
                  <button type="button" className="ed-ico risk" aria-label={`Quitar ${c.name || "opción"}`} disabled={g.choices.length === 1} onClick={() => set(k, { choices: g.choices.filter((_, i) => i !== n) })}><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
            <button type="button" className="ed-add" onClick={() => set(k, { choices: [...g.choices, choice("", size ? price : 0)] })}><Plus size={15} /> Agregar opción</button>
          </fieldset>
        );
      })}
      {value.length < 8 && <div className="ed-presets">
        {PRESETS.filter((x) => !(x.label === "Tamaños" && hasSize)).map((x) => <button key={x.label} type="button" onClick={() => onChange([...value, x.make(price)])}><b><Plus size={14} /> {x.label}</b><small>{x.help}</small></button>)}
      </div>}
      {copyFrom.length > 0 && !value.length && (
        <label className="block text-sm">O copia las opciones de otro plato
          <select className="adm-field mt-1" value="" onChange={(e) => { const from = copyFrom.find((x) => x.id === e.target.value); if (from) onChange(structuredClone(from.options)); }}>
            <option value="">Elige un plato…</option>{copyFrom.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
