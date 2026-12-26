import { useEffect, useRef } from "react";
import { useSignInOptions } from "@/components/admin/LoginForm";

type Api = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void };
type W = Window & { turnstile?: Api };
let loading: Promise<void> | null = null;
const load = () => (loading ??= new Promise<void>((ok, no) => {
  const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true;
  s.onload = () => ok(); s.onerror = () => { loading = null; s.remove(); no(new Error("blocked")); }; document.head.append(s);
}));
/** «I am not a robot» of Cloudflare. Shows nothing until its keys exist. `round` changes after each try, because a token works once. */
export function Robot({ onToken, round, lang = "es", blocked }: { onToken: (t: string) => void; round: number; lang?: string; blocked: string }) {
  const key = useSignInOptions().data?.robot ?? "", box = useRef<HTMLDivElement>(null), id = useRef(""), note = useRef<HTMLParagraphElement>(null), out = useRef(onToken);
  out.current = onToken;
  useEffect(() => {
    if (!key) return;
    let on = true;
    load().then(() => {
      if (on && box.current) id.current = (window as W).turnstile!.render(box.current, { sitekey: key, language: lang, theme: "light", size: "flexible", callback: (t: string) => out.current(t), "expired-callback": () => out.current(""), "error-callback": () => { out.current(""); return true; } });
    }).catch(() => { if (note.current) note.current.hidden = false; });
    return () => { on = false; if (id.current) { try { (window as W).turnstile?.remove(id.current); } catch { /* already gone */ } id.current = ""; } };
  }, [key, lang]);
  useEffect(() => { if (round && id.current) { out.current(""); (window as W).turnstile?.reset(id.current); } }, [round]);
  return key ? <div className="robot"><div ref={box} /><p ref={note} hidden role="alert">{blocked}</p></div> : null;
}
