import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { AuthPage } from "@/components/admin/AuthPage";
import { Logo } from "@/components/app/Pages";
import { Robot } from "@/components/app/Robot";
import { PasswordField } from "@/components/admin/PasswordField";
import { appClient } from "@/lib/app-client";
import type { LockInfo } from "@/lib/service";
import type { MyRestaurant } from "@/lib/session.server";
import { PASSWORD_HINT } from "@/lib/team-rules";
import { PROVIDER_NAME, signInOptions, type Provider } from "@/lib/social";

const email = z.string().trim().email("Correo no válido").max(255);
const ICON: Record<Provider, ReactNode> = {
  google: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" /><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z" /><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.1A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" /></svg>,
  facebook: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z" /></svg>,
  apple: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path fill="currentColor" d="M17.1 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.2 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3.1 2.5 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.6-1-2.7-4zM14.7 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.6-2.8 1.4-.6.7-1.2 1.9-1 3 1 .1 2.1-.6 2.8-1.4z" /></svg>,
};
export const useSignInOptions = () => useQuery({ queryKey: ["sign-in"], queryFn: () => signInOptions(), staleTime: Infinity });

/** Buttons of the providers that are set up; nothing when there are none. */
export function SocialButtons({ next, label = "Continuar con" }: { next: string; label?: string }) {
  const list = useSignInOptions().data?.providers ?? [];
  if (!list.length) return null;
  return <div className="grid gap-2">{list.map((p) => <a key={p} className="social-btn" href={`/api/auth/${p}?next=${encodeURIComponent(next)}`}>{ICON[p]} {label} {PROVIDER_NAME[p]}</a>)}</div>;
}

/** Sign in to the platform, or to one restaurant when it shows its brand. */
export function LoginForm({ brand, next, onIn, onLocked, footer, sample = false }: { sample?: boolean; brand?: { name: string; logoSrc: string } | undefined; next: string; onIn?: ((r: { superadmin: boolean; restaurants: MyRestaurant[] }) => void) | undefined; onLocked?: ((lock: LockInfo) => void) | undefined; footer?: ReactNode }) {
  const [mode, setMode] = useState<"in" | "forgot">("in"), [mail, setMail] = useState(""), [password, setPassword] = useState(""), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), [code, setCode] = useState(""), [robot, setRobot] = useState(""), [round, setRound] = useState(0), [temp, setTemp] = useState(false), [fresh, setFresh] = useState(""), [again, setAgain] = useState(""), [invite, setInvite] = useState<{ renew: boolean } | null>(null), [joinKey, setJoinKey] = useState("");
  // A new password is chosen with a temporary one, or when another restaurant opened the account.
  const renew = temp || !!invite?.renew, asking = temp || !!invite;
  const back = () => { setTemp(false); setInvite(null); setJoinKey(""); setAsk(false); setCode(""); setPassword(""); setFresh(""); setAgain(""); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = email.safeParse(mail);
    if (!m.success) { toast.error(m.error.issues[0]?.message ?? "Correo no válido"); return; }
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await appClient.auth.resetPasswordForEmail(m.data, robot);
        if (error) throw error;
        toast.success("Si el correo tiene una cuenta, te llegará un enlace para crear una nueva contraseña."); setMode("in");
      } else {
        if (!password) { toast.error("Escribe tu contraseña"); return; }
        if (invite && !joinKey) { toast.error("Escribe la clave que te dio el restaurante"); return; }
        if (renew && fresh !== again) { toast.error("Las dos contraseñas nuevas no coinciden"); return; }
        const r = await appClient.auth.signInWithPassword({ email: m.data, password, robot, ...(ask ? { code } : {}), ...(renew ? { next: fresh } : {}), ...(invite ? { join: joinKey } : {}) });
        if (r.error) throw r.error;
        if (r.temp) { setTemp(true); return; }
        if (r.join) { setInvite(r.join); return; }
        if (r.code) { setAsk(true); return; }
        if (r.locked) onLocked?.(r.locked); else onIn?.({ superadmin: !!r.superadmin, restaurants: r.restaurants ?? [] });
      }
    } catch (err) { toast.error(err instanceof Error ? err.message : "No se pudo completar. Intenta de nuevo."); } finally { setBusy(false); setRound((n) => n + 1); }
  };
  return (
    <AuthPage sample={sample}>
      <form onSubmit={submit} className="auth-card" noValidate>
        {brand ? <div className="auth-brand">{brand.logoSrc && <img src={brand.logoSrc} alt="" />}<b>{brand.name}</b></div> : <a href="/" aria-label="MenuYApp, inicio"><Logo /></a>}
        <h1>{invite ? `Únete ${brand ? `a ${brand.name}` : "al equipo"}` : temp ? "Crea tu contraseña" : mode === "in" ? (brand ? "Entra a tu panel" : "Bienvenido de nuevo") : "Recupera tu acceso"}</h1>
        <p>{invite ? `Tu correo ya tenía una cuenta. Para confirmar que eres tú, escribe la clave que te dio el restaurante${invite.renew ? " y elige una contraseña que solo tú conozcas" : ""}. Solo se pide esta vez.` : temp ? "Entraste con una clave temporal. Elige ahora una contraseña que solo tú conozcas." : mode === "in" ? "Pedidos, carta y caja en un solo lugar." : "Escribe tu correo y te enviamos un enlace para crear una contraseña nueva."}</p>
        {mode === "in" && !asking && <SocialButtons next={next} />}
        <label>Correo<input className="adm-field" type="email" autoComplete="email" readOnly={asking} value={mail} onChange={(e) => setMail(e.target.value)} /></label>
        {invite && <label>Clave que te dio el restaurante<PasswordField value={joinKey} onChange={setJoinKey} placeholder="La que te entregaron" autoComplete="off" /></label>}
        {renew && <><label>Contraseña nueva<PasswordField value={fresh} onChange={setFresh} placeholder="Tu contraseña nueva" autoComplete="new-password" /><small>{PASSWORD_HINT}</small></label><label>Repítela<PasswordField value={again} onChange={setAgain} placeholder="La misma contraseña" autoComplete="new-password" /></label></>}
        {mode === "in" && !asking && <label>Contraseña<PasswordField value={password} onChange={setPassword} placeholder="Tu contraseña" autoComplete="current-password" /></label>}
        {mode === "in" && ask && <label>Código de seguridad<input className="adm-field" autoFocus autoComplete="one-time-code" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} placeholder="6 números de tu aplicación" /><small>¿No tienes el celular? Escribe uno de tus códigos de respaldo.</small></label>}
        {!sample && <Robot onToken={setRobot} round={round} blocked="Tu navegador bloqueó la comprobación contra robots. Desactiva el bloqueador para esta página y recárgala." />}
        <button disabled={busy} className="btn-fire w-full justify-center">{busy ? "Un momento…" : asking ? (renew ? "Guardar y entrar" : "Entrar al equipo") : mode === "in" ? "Entrar" : "Enviar enlace"}</button>
        <button type="button" className="auth-link" onClick={() => { if (asking) back(); else setMode(mode === "in" ? "forgot" : "in"); }}>{mode === "in" && !asking ? "¿Olvidaste tu contraseña?" : "Volver"}</button>
        {footer}
      </form>
    </AuthPage>
  );
}
