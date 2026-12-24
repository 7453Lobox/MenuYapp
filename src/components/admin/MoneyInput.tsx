import { useEffect, useState } from "react";
import { decimals, editMoney, parseMoney } from "@/lib/money";

/** Amount in the restaurant's currency: "32.000" in Colombia, "12,50" in Spain. `null` is an empty field. */
export function MoneyInput({ value, onChange, className = "", ...rest }: { value: number | null | undefined; onChange: (n: number | null) => void; className?: string; "aria-label"?: string; placeholder?: string; autoFocus?: boolean; id?: string }) {
  const show = (n: number | null | undefined) => (n == null ? "" : decimals() ? editMoney(n).replace(".", ",") : n.toLocaleString("es-CO"));
  const [text, setText] = useState(() => show(value));
  useEffect(() => { setText((t) => ((t.trim() ? parseMoney(t) : null) === (value ?? null) ? t : show(value))); }, [value]);
  return <input {...rest} className={`adm-field ${className}`} inputMode={decimals() ? "decimal" : "numeric"} maxLength={12} value={text}
    onChange={(e) => {
      const raw = e.target.value.replace(decimals() ? /[^\d.,]/g : /\D/g, ""), n = raw ? parseMoney(raw) : null;
      setText(decimals() ? raw : show(n)); onChange(n);
    }} onBlur={() => setText(show(value))} />;
}
