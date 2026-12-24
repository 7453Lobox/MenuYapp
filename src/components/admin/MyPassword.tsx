import { useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { access } from "@/lib/access.functions";
import { PasswordField } from "./PasswordField";
import { PASSWORD_HINT, WEAK_PASSWORD_MSG, isWeakPasswordError } from "@/lib/team-rules";

export function MyPassword({ email, name }: { email: string; name: string }) {
  const qc = useQueryClient();
  const [myName, setMyName] = useState(name);
  const [savingName, setSavingName] = useState(false);
  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (myName.trim().length < 2) { toast.error("Escribe tu nombre"); return; }
    setSavingName(true);
    try { await access({ data: { action: "setMyName", payload: { name: myName } } }); toast.success("Nombre guardado"); await qc.invalidateQueries({ queryKey: ["my-role"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); } finally { setSavingName(false); }
  };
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
    <div className="max-w-md space-y-4 rounded-b-2xl rounded-tr-2xl border bg-card p-5">
    <form onSubmit={saveName} className="space-y-2">
      <h3 className="text-base">Mi nombre</h3>
      <div className="flex flex-wrap gap-2">
        <input className="adm-field min-w-[200px] flex-1" placeholder="Nombre y apellido" aria-label="Mi nombre" maxLength={60} value={myName} onChange={(e) => setMyName(e.target.value)} />
        <button className="btn-fire" disabled={savingName}>{savingName ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
    <form onSubmit={submit} className="space-y-3 border-t pt-4">
      <h3 className="text-base">Cambiar contraseña</h3>
      <p className="text-sm text-muted-foreground">Si el administrador te dio una contraseña temporal, cámbiala aquí por una que solo tú conozcas.</p>
      <PasswordField value={current} onChange={setCurrent} placeholder="Contraseña actual" autoComplete="current-password" />
      <PasswordField value={next} onChange={setNext} placeholder="Nueva contraseña" />
      <p className="text-xs text-muted-foreground">{PASSWORD_HINT}</p>
      <PasswordField value={again} onChange={setAgain} placeholder="Repite la nueva contraseña" />
      <button className="btn-fire" disabled={busy}>{busy ? "Guardando…" : "Cambiar contraseña"}</button>
    </form>
    </div>
  );
}
