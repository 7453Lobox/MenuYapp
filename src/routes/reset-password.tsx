import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AuthPage } from "@/components/admin/AuthPage";
import { Logo } from "@/components/app/Pages";
import { PasswordField } from "@/components/admin/PasswordField";
import { access } from "@/lib/access.functions";
import { PASSWORD_HINT } from "@/lib/team-rules";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({ meta: [{ title: "Nueva contraseña · MenuYApp" }, { name: "robots", content: "noindex" }, { name: "referrer", content: "no-referrer" }] }),
  component: Reset,
});

function Reset() {
  const nav = useNavigate();
  // After «#», so the secret never reaches a server log.
  const [token] = useState(() => window.location.hash.slice(1));
  const [pw, setPw] = useState(""), [again, setAgain] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== again) { toast.error("Las contraseñas no coinciden"); return; }
    setBusy(true);
    try { await access({ data: { action: "reset", payload: { token, password: pw } } }); toast.success("Contraseña actualizada. Ya puedes entrar."); void nav({ to: "/ingresar", replace: true }); }
    catch (err) { toast.error(err instanceof Error ? err.message : "El enlace venció"); } finally { setBusy(false); }
  };
  return (
    <AuthPage><form onSubmit={submit} className="auth-card">
      <a href="/" aria-label="MenuYApp, inicio"><Logo /></a><h1>Nueva contraseña</h1><p>{PASSWORD_HINT}</p>
      <PasswordField value={pw} onChange={setPw} placeholder="Nueva contraseña" /><PasswordField value={again} onChange={setAgain} placeholder="Repite la contraseña" />
      <button className="btn-fire w-full justify-center" disabled={busy || !token}>{busy ? "Guardando…" : token ? "Guardar" : "El enlace no es válido"}</button>
    </form></AuthPage>
  );
}
