import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { pos, type PosInput } from "@/lib/pos.functions";
import { KITCHEN_LABEL, type KitchenState } from "@/lib/pos";
import type { PosOrder } from "@/lib/pos.server";
import { useLive, type Live } from "@/lib/live";
import { parseMoney, timeZone } from "@/lib/money";

export function usePosCall() {
  const call = useServerFn(pos);
  return <T extends PosInput>(data: T) => call({ data });
}

export const POS_SETTINGS_KEY = ["pos-settings"] as const;
export function usePosSettings(enabled = true) {
  const call = usePosCall();
  return useQuery({
    queryKey: POS_SETTINGS_KEY,
    queryFn: async () => {
      const r = await call({ action: "settings" });
      if (r?.kind !== "settings") throw new Error("Sin datos");
      return r;
    },
    enabled,
    staleTime: 30_000,
  });
}

/** The live connection brings the changes; this slow reload only covers a connection the network blocks. */
export const BACKUP = 45_000;
/** Reloads each list the moment something changes in the restaurant (several changes at once make one reload). */
export function useStaffLive(map: Partial<Record<Live["type"], readonly QueryKey[]>>) {
  const qc = useQueryClient(), due = useRef(new Map<string, QueryKey>()), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useLive((e) => {
    for (const k of e.type === "sync" ? Object.values(map).flat() : map[e.type] ?? []) due.current.set(JSON.stringify(k), k);
    if (!due.current.size) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { const keys = [...due.current.values()]; due.current.clear(); for (const queryKey of keys) void qc.invalidateQueries({ queryKey }); }, 60);
  }, { staff: true });
}

/** Re-renders every `ms` so timers and "hace 5 min" stay current. */
export function useTick(ms = 15_000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]);
}

export const minutesSince = (iso: string | null | undefined, now = Date.now()) => (iso ? Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000)) : 0);
export const ago = (iso: string | null | undefined) => {
  const m = minutesSince(iso);
  return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h ${m % 60} min`;
};
export const clock = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: timeZone() }) : "");
export const deliveryText = (o: Pick<PosOrder, "delivery" | "table">) => (o.delivery === "mesa" ? `Mesa ${o.table}` : o.delivery === "domicilio" ? "Domicilio" : "Recoger");
export const digits = (s: string) => parseMoney(s);
export const kitchenLabel = (k: KitchenState) => KITCHEN_LABEL[k];

/** Short alert sound, unless the browser blocks audio before any click. */
export function beep(times = 2) {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = i % 2 ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.22 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.22 + 0.2);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + i * 0.22); o.stop(ctx.currentTime + i * 0.22 + 0.22);
    }
    setTimeout(() => ctx.close(), 1500);
  } catch { /* no audio */ }
}

/** Calls `onNew` when ids appear that were not in the previous list (not on the first load). */
export function useNewIds(ids: string[] | undefined, onNew: (fresh: string[]) => void) {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!ids) return;
    if (seen.current) {
      const fresh = ids.filter((id) => !seen.current!.has(id));
      if (fresh.length) onNew(fresh);
    }
    seen.current = new Set(ids);
  }, [ids?.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function Pill({ tone = "muted", children }: { tone?: "muted" | "red" | "green" | "amber" | "ink"; children: React.ReactNode }) {
  return <span className={`pos-pill ${tone}`}>{children}</span>;
}
