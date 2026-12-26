import { useEffect, useRef } from "react";
import { useSignInOptions } from "@/components/admin/LoginForm";

type Api = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void };
type W = Window & { turnstile?: Api };
/** The widget loaded but Cloudflare refused it: a wrong key or a domain missing in Turnstile. Not the visitor's fault. */
const FAILED: Record<string, string> = { es: "La comprobación contra robots no cargó. Recarga la página; si sigue igual, avísanos con este código:", en: "The robot check did not load. Reload the page; if it keeps failing, send us this code:", pt: "A verificação contra robôs não carregou. Recarregue a página; se continuar, envie-nos este código:", fr: "La vérification anti-robots ne s'est pas chargée. Rechargez la page ; si cela continue, envoyez-nous ce code :", de: "Die Roboterprüfung wurde nicht geladen. Laden Sie die Seite neu; falls es weiter fehlschlägt, senden Sie uns diesen Code:", it: "Il controllo anti-robot non si è caricato. Ricarica la pagina; se continua, inviaci questo codice:" };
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
    const say = (text: string) => { if (note.current) { note.current.textContent = text; note.current.hidden = !text; } }, failed = (code: string) => say(`${FAILED[lang] ?? FAILED["es"]} ${code}`);
    load().then(() => {
      try {
      if (on && box.current) id.current = (window as W).turnstile!.render(box.current, { sitekey: key, language: lang, theme: "light", size: "flexible", callback: (t: string) => { say(""); out.current(t); }, "expired-callback": () => out.current(""), "error-callback": (code: unknown) => { out.current(""); failed(String(code)); return true; } });
      } catch { failed("clave"); }
    }).catch(() => say(blocked));
    return () => { on = false; if (id.current) { try { (window as W).turnstile?.remove(id.current); } catch { /* already gone */ } id.current = ""; } };
  }, [key, lang, blocked]);
  useEffect(() => { if (round && id.current) { out.current(""); (window as W).turnstile?.reset(id.current); } }, [round]);
  return key ? <div className="robot"><div ref={box} /><p ref={note} hidden role="alert" /></div> : null;
}
