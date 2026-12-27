import { useEffect, useRef, useState, type ReactNode } from "react";

/** What the person chose on this device. */
export const read = <T extends string>(k: string, ok: readonly T[], d: T): T => { try { const v = localStorage.getItem(k) as T; return ok.includes(v) ? v : d; } catch { return d; } };
export const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

/** A menu that opens under its button and closes with Escape, a click outside or a choice. */
export function Drop({ label, className = "", right = false, on = false, children }: { label: ReactNode; className?: string; right?: boolean; on?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); };
  }, [open]);
  return <div className="pn-drop" ref={box}><button ref={btn} type="button" className={`${className} ${on ? "on" : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>{open && <div className={`pn-pop ${right ? "right" : ""}`}>{children(() => setOpen(false))}</div>}</div>;
}
