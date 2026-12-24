import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { cartTotal, lineKey, type CartLine } from "@/lib/order";
import { lsKey } from "./tenant";

type AddInput = Omit<CartLine, "key">;

type Ctx = {
  lines: CartLine[];
  count: number;
  total: number;
  add: (i: AddInput) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  open: boolean;
  setOpen: (o: boolean) => void;
};

// Keep one context instance across hot reloads so provider and hook always match.
const g = globalThis as { __cartCtx?: React.Context<Ctx | null> };
const CartCtx = (g.__cartCtx ??= createContext<Ctx | null>(null));
const valid = (l: unknown): l is CartLine => {
  const x = l as CartLine | null;
  return !!x && typeof x.key === "string" && typeof x.itemId === "string" && typeof x.name === "string" && typeof x.basePrice === "number" && typeof x.qty === "number" && x.qty > 0 && Array.isArray(x.options);
};

/** One cart per restaurant: `slug` changes the storage key. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(lsKey("cart")) ?? "[]");
      if (Array.isArray(parsed)) setLines(parsed.filter(valid));
    } catch { /* ignore */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) try { localStorage.setItem(lsKey("cart"), JSON.stringify(lines)); } catch { /* ignore */ }
  }, [lines, ready]);

  const add = useCallback((i: AddInput) => {
    const key = lineKey(i.itemId, i.options, i.note);
    setLines((prev) => {
      const found = prev.find((l) => l.key === key);
      if (found) return prev.map((l) => (l.key === key ? { ...l, qty: Math.min(30, l.qty + i.qty) } : l));
      return [...prev, { ...i, key, note: i.note?.trim() || undefined }];
    });
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setLines((prev) => (qty <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, qty: Math.min(30, qty) } : l))));
  }, []);
  const remove = useCallback((key: string) => setLines((p) => p.filter((l) => l.key !== key)), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo(
    () => ({ lines, count: lines.reduce((s, l) => s + l.qty, 0), total: cartTotal(lines), add, setQty, remove, clear, open, setOpen }),
    [lines, add, setQty, remove, clear, open],
  );
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart() {
  const c = useContext(CartCtx);
  if (!c) throw new Error("useCart fuera de CartProvider");
  return c;
}
