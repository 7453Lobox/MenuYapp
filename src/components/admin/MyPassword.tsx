import { useState } from "react";
import { toast } from "sonner";
import { access } from "@/lib/access.functions";
import { PasswordField } from "./PasswordField";
import { PASSWORD_HINT, WEAK_PASSWORD_MSG, isWeakPasswordError } from "@/lib/team-rules";

export function MyPassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) { toast.error("La nueva contraseña debe tener al menos 8 caracteres"); return; }
    if (next !== again) { toast.error("Las contraseñas no coinciden"); return; }
    setBusy(true);
    try {
      await access({ data: { action: "changePassword", payload: { current, password: next } } });
      toast.success("Contraseña actualizada");
      setCurrent(""); setNext(""); setAgain("");
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo cambiar la contraseña"); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <h2>Cambiar contraseña</h2>
      <p className="text-sm text-muted-foreground">Si el administrador te dio una contraseña temporal, cámbiala aquí por una que solo tú conozcas.</p>
      <PasswordField value={current} onChange={setCurrent} placeholder="Contraseña actual" autoComplete="current-password" />
      <PasswordField value={next} onChange={setNext} placeholder="Nueva contraseña" />
      <p className="text-xs text-muted-foreground">{PASSWORD_HINT}</p>
      <PasswordField value={again} onChange={setAgain} placeholder="Repite la nueva contraseña" />
      <button className="btn-fire" disabled={busy}>{busy ? "Guardando…" : "Cambiar contraseña"}</button>
    </form>
  );
}
