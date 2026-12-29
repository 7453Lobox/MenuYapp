import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { LoginLook } from "@/lib/login-look";
import { loginLook } from "@/lib/login-look.functions";

/** What «Pantalla de ingreso» sends to its preview while the photo is being arranged. */
export const SAMPLE = "my:login-look", READY = "my:login-ready";

/** Every sign-in page: the photo chosen in the Super Admin behind, the card in front. */
export function AuthPage({ sample = false, children }: { sample?: boolean; children: ReactNode }) {
  const saved = useQuery({ queryKey: ["login-look"], queryFn: () => loginLook(), staleTime: Infinity, enabled: !sample }).data;
  const [draft, setDraft] = useState<LoginLook>(), [shown, setShown] = useState(false), look = sample ? draft : saved;
  useEffect(() => {
    if (!sample || window.parent === window) return;
    const hear = (e: MessageEvent) => { if (e.origin === location.origin && e.source === window.parent && e.data?.type === SAMPLE) setDraft(e.data.look as LoginLook); };
    addEventListener("message", hear); window.parent.postMessage({ type: READY }, location.origin);
    return () => removeEventListener("message", hear);
  }, [sample]);
  const vars = look && { "--cx": `${look.pc.x}%`, "--cy": `${look.pc.y}%`, "--cz": look.pc.zoom, "--px": `${look.phone.x}%`, "--py": `${look.phone.y}%`, "--pz": look.phone.zoom, "--blur": `${look.blur}px` };
  return (
    <main className="auth-page" style={vars as CSSProperties | undefined}>
      <div className={`auth-photo ${shown ? "on" : ""}`} aria-hidden>{look && <picture><source media="(max-width: 820px)" srcSet={look.phone.src} /><img src={look.pc.src} alt="" onLoad={() => setShown(true)} /></picture>}</div>
      <div className="auth-in" inert={sample}>{children}</div>
    </main>
  );
}
