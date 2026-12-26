/** One live connection per tab. It only says what changed; each screen then asks for its own data. */
import { useEffect, useRef, useState } from "react";
import { currentSlug } from "./tenant";

export type Live = { type: "menu" | "orders" | "tables" | "alerts" | "status" | "billing"; order?: string } | { type: "sync" };
type Conn = { es: EventSource; on: Set<(e: Live) => void>; state: Set<(ok: boolean) => void>; ok: boolean; lost: boolean };
const conns = new Map<string, Conn>();

function open(url: string): Conn {
  let c = conns.get(url);
  if (c) return c;
  const es = new EventSource(url);
  c = { es, on: new Set(), state: new Set(), ok: false, lost: false };
  conns.set(url, c);
  const set = (ok: boolean) => { c.ok = ok; c.state.forEach((f) => f(ok)); };
  es.onopen = () => {
    // After a cut (wifi, screen off) something may have changed meanwhile: everybody reads again.
    if (c.lost) c.on.forEach((f) => f({ type: "sync" }));
    c.lost = false; set(true);
  };
  es.onerror = () => {
    c.lost = true; set(false);
    // The browser reconnects by itself, except when the server answered with an error.
    if (es.readyState === EventSource.CLOSED && conns.get(url) === c) {
      conns.delete(url);
      const { on, state } = c;
      setTimeout(() => { if (!on.size || conns.has(url)) return; const n = open(url); n.lost = true; on.forEach((f) => n.on.add(f)); state.forEach((f) => n.state.add(f)); }, 4000 + Math.random() * 3000);
    }
  };
  es.onmessage = (m) => { try { const e = JSON.parse(m.data as string) as Live; c.on.forEach((f) => f(e)); } catch { /* ignore */ } };
  return c;
}

/** Calls `onEvent` when something changes in the restaurant. Returns whether the connection is alive. */
export function useLive(onEvent: (e: Live) => void, opts: { staff?: boolean; order?: string | null; on?: boolean } = {}): boolean {
  const { staff = false, order = null, on = true } = opts;
  const fn = useRef(onEvent);
  fn.current = onEvent;
  const [ok, setOk] = useState(true);
  useEffect(() => {
    const slug = currentSlug();
    if (!on || !slug || typeof EventSource === "undefined") return;
    const url = `/api/live?r=${slug}${staff ? "&staff=1" : ""}${order ? `&order=${encodeURIComponent(order)}` : ""}`;
    const c = open(url), cb = (e: Live) => fn.current(e), st = (v: boolean) => setOk(v);
    c.on.add(cb); c.state.add(st);
    return () => {
      for (const x of new Set([c, conns.get(url)])) { x?.on.delete(cb); x?.state.delete(st); }
      const now = conns.get(url);
      if (now && !now.on.size) { now.es.close(); conns.delete(url); }
    };
  }, [staff, order, on]);
  return ok;
}
