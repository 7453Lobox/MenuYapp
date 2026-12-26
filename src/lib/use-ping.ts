import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

type Nav = Navigator & { globalPrivacyControl?: boolean; userAgentData?: { getHighEntropyValues: (k: string[]) => Promise<{ model?: string }> } };
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => (b % 36).toString(36)).join("");
/** Tells the server that this page is being looked at. No cookies; it respects «do not track» from the browser. */
export function usePing() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const base = useRef<Record<string, unknown> | null>(null), send = useRef<(bye?: boolean) => void>(() => undefined), at = useRef(path);
  at.current = path;
  useEffect(() => {
    const n = navigator as Nav;
    if (window.parent !== window || n.globalPrivacyControl || n.doNotTrack === "1" || n.webdriver) return;
    let stop = false, timer: ReturnType<typeof setInterval> | undefined;
    const utm = new URLSearchParams(location.search).get("utm_source");
    send.current = (bye) => {
      if (!base.current || (!bye && document.visibilityState !== "visible")) return;
      void fetch("/api/ping", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ ...base.current, path: at.current, ...(bye ? { bye: true } : {}) }) }).catch(() => undefined);
    };
    const start = async () => {
      let model = "";
      try { model = (await n.userAgentData?.getHighEntropyValues(["model"]))?.model ?? ""; } catch { /* not told */ }
      if (stop) return;
      const dpr = Math.round((devicePixelRatio || 1) * 10) / 10, w = Math.min(screen.width, screen.height), h = Math.max(screen.width, screen.height), touch = n.maxTouchPoints > 1;
      base.current = { id: newId(), screen: `${touch ? w : screen.width}x${touch ? h : screen.height}@${Math.min(9, dpr)}`, touch, lang: n.language.slice(0, 5), tz: Intl.DateTimeFormat().resolvedOptions().timeZone.slice(0, 40), ...(model ? { model: model.slice(0, 40) } : {}), ...(document.referrer ? { ref: document.referrer.slice(0, 300) } : {}), ...(utm ? { utm: utm.slice(0, 40) } : {}) };
      send.current(); timer = setInterval(() => send.current(), 25_000);
    };
    const first = setTimeout(() => void start(), 1200);
    const seen = () => send.current(document.visibilityState !== "visible"), bye = () => send.current(true);
    document.addEventListener("visibilitychange", seen); addEventListener("pagehide", bye);
    return () => { stop = true; clearTimeout(first); clearInterval(timer); document.removeEventListener("visibilitychange", seen); removeEventListener("pagehide", bye); };
  }, []);
  useEffect(() => { send.current(); }, [path]);
}
