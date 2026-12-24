import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Eye, EyeOff } from "lucide-react";
import { useBrand } from "@/lib/brand-context";
import { appClient } from "@/lib/app-client";
import type { LockInfo } from "@/lib/service";

const email = z.string().trim().email("Correo no válido").max(255);

export function LoginForm({ onLocked }: { onLocked: (lock: LockInfo) => void }) {
  const { name, logoSrc } = useBrand();
  const [mode, setMode] = useState<"in" | "forgot">("in");
  const [mail, setMail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { try { const t = localStorage.getItem("hw-theme"); if (t) document.documentElement.dataset["theme"] = t; } catch { /* ignore */ } }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = email.safeParse(mail);
    if (!m.success) { toast.error(m.error.issues[0]?.message ?? "Correo no válido"); return; }
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await appClient.auth.resetPasswordForEmail(m.data, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        toast.success("Si el correo tiene acceso, te llegará un enlace para crear una nueva contraseña.");
        setMode("in");
      } else {
        if (password.length < 6) { toast.error("Escribe tu contraseña"); return; }
        const { error, locked } = await appClient.auth.signInWithPassword({ email: m.data, password });
        if (error) throw error;
        if (locked) onLocked(locked);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo completar. Intenta de nuevo.");
    } finally { setBusy(false); }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border bg-card p-7 shadow-2xl space-y-4">
        <img src={logoSrc} alt={name} className="mx-auto h-28 w-28 object-contain" />
        <h1 className="text-center text-2xl text-primary">Panel de administración</h1>
        <p className="text-center text-sm text-muted-foreground">{mode === "in" ? "Inicia sesión con la cuenta que te dio el administrador." : "Escribe tu correo y te enviaremos un enlace para recuperar tu contraseña."}</p>
        <input className="adm-field" type="email" placeholder="Correo" autoComplete="email" value={mail} onChange={(e) => setMail(e.target.value)} aria-label="Correo" />
        {mode === "in" && (
          <div className="relative">
            <input className="adm-field !pr-10" type={show ? "text" : "password"} placeholder="Contraseña" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Contraseña" />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </div>
        )}
        <button disabled={busy} className="btn-fire w-full justify-center">{busy ? "Un momento…" : mode === "in" ? "Iniciar sesión" : "Enviar enlace"}</button>
        <button type="button" className="w-full text-sm text-muted-foreground underline" onClick={() => setMode(mode === "in" ? "forgot" : "in")}>
          {mode === "in" ? "¿Olvidaste tu contraseña?" : "Volver a iniciar sesión"}
        </button>
        <Link to="/" className="block text-center text-sm text-primary">← Volver a la carta</Link>
      </form>
    </main>
  );
}
