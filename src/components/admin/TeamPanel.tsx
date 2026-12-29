import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { KeyRound, Pencil, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { createMember, deleteMember, listTeam, setMemberName, setMemberPassword, setMemberRole } from "@/lib/team.functions";
import { ConfirmDialog } from "./ConfirmDialog";
import { useBrand } from "@/lib/brand-context";
import { LIMITED_ROLES, PASSWORD_HINT, ROLE_LABEL, canManage, limitSlot, type TeamRole } from "@/lib/team-rules";
import { SendAccess, TeamLink } from "./TeamLink";
import { PasswordField } from "./PasswordField";

const DESC: Record<TeamRole, string> = {
  superadmin: "Desarrollador",
  owner: "Control total. Solo el desarrollador puede modificarla.",
  admin: "Edita toda la carta y gestiona al personal de cocina y caja.",
  staff: "Cocina y caja juntas (rol anterior): Caja, cocina y Disponible / Agotado.",
  caja: "Confirma pedidos, envía comandas, cobra y hace el cierre de caja.",
  cocina: "Ve la pantalla de cocina y marca platos como Disponible o Agotado.",
  domiciliario: "Solo ve sus entregas.",
  mesero: "Abre mesas, toma pedidos por rondas y pide la cuenta desde el celular.",
};

export function TeamPanel({ me }: { me: TeamRole }) {
  const { name: brandName } = useBrand();
  const qc = useQueryClient();
  const list = useServerFn(listTeam), create = useServerFn(createMember), setPw = useServerFn(setMemberPassword), setRole = useServerFn(setMemberRole), del = useServerFn(deleteMember), setName = useServerFn(setMemberName);
  const q = useQuery({ queryKey: ["team"], queryFn: () => list() });
  const [name, setNewName] = useState("");
  const [email, setEmail] = useState("");
  const [nameFor, setNameFor] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [pw, setPwd] = useState("");
  const [role, setR] = useState<TeamRole>("caja");
  const [pwFor, setPwFor] = useState<string | null>(null);
  const [newPw, setNewPw] = useState("");
  const [toDelete, setToDelete] = useState<{ id: string; email: string; waiting: boolean } | null>(null);
  const [ready, setReady] = useState<{ name: string; email: string; role: string; waiting: boolean } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["team"] });
  const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo completar");

  const add = useMutation({
    mutationFn: () => create({ data: { name, email, password: pw, role: role as Exclude<TeamRole, "superadmin"> } }),
    onSuccess: (r) => { const waiting = "waiting" in r && !!r.waiting; toast.success(waiting ? `${name} ya tenía cuenta. Falta que entre con la clave que escribiste.` : `Cuenta creada para ${name}. Entrégale su contraseña temporal.`); setReady({ name: name.trim(), email: email.trim().toLowerCase(), role: ROLE_LABEL[role], waiting }); setNewName(""); setEmail(""); setPwd(""); refresh(); },
    onError: err,
  });
  const pwM = useMutation({ mutationFn: (id: string) => setPw({ data: { id, password: newPw } }), onSuccess: () => { toast.success("Contraseña asignada"); setPwFor(null); setNewPw(""); }, onError: err });
  const roleM = useMutation({ mutationFn: (v: { id: string; role: TeamRole }) => setRole({ data: { id: v.id, role: v.role as Exclude<TeamRole, "superadmin"> } }), onSuccess: () => { toast.success("Rol actualizado"); refresh(); }, onError: err });
  const nameM = useMutation({ mutationFn: (id: string) => setName({ data: { id, name: editName } }), onSuccess: () => { toast.success("Nombre actualizado"); setNameFor(null); refresh(); }, onError: err });
  const delM = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: () => { toast.success("Listo, ya no puede entrar"); refresh(); }, onError: err });

  const roles = q.data?.assignable ?? [];
  const limits = q.data?.limits, counts = q.data?.counts;
  // A role is full when its quota (set in Super Admin) is used; changing to a role with the same quota is allowed.
  const isFull = (r: TeamRole, from?: TeamRole) => { const s = limitSlot(r); return !!s && !!limits && !!counts && (!from || limitSlot(from) !== s) && counts[s] >= limits[s]; };
  const free = roles.filter((r) => !isFull(r));
  const full = roles.length > 0 && free.length === 0;
  useEffect(() => { if (free.length && !free.includes(role)) setR(free[0]!); }, [free.join(","), role]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="space-y-5 rounded-b-2xl rounded-tr-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg">Equipo y accesos</h2>
        {limits && counts && <div className="flex flex-wrap gap-1.5">
          {LIMITED_ROLES.filter((r) => limits[r] > 0 || counts[r] > 0).map((r) => (
            <span key={r} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${counts[r] >= limits[r] ? "bg-destructive text-background" : "bg-[var(--card2)]"}`}>{ROLE_LABEL[r]} {counts[r]}/{limits[r]}</span>
          ))}
        </div>}
      </div>

      <TeamLink />

      {q.isLoading ? <p className="text-muted-foreground">Cargando equipo…</p> : q.isError ? <p className="text-destructive">No se pudo cargar el equipo.</p> : (
        <div className="space-y-3">
          {(q.data?.members ?? []).map((m) => {
            const manage = canManage(me, m.role), can = manage && !m.waiting;
            return (
              <article key={m.id} className="rounded-xl border bg-[var(--card2)] p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <ShieldCheck size={18} className="text-[var(--amber)]" />
                  <div className="min-w-[12rem] flex-1">
                    <p className="truncate font-semibold">{m.name || <span className="text-destructive">Sin nombre</span>}</p>
                    <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                    <p className="text-xs text-muted-foreground">{ROLE_LABEL[m.role]} · {DESC[m.role]}</p>
                    {m.waiting && <p className="mt-1 text-xs font-semibold text-[var(--amber)]">{m.waiting === "late" ? "La invitación venció. Agrega a esta persona otra vez para darle una clave nueva." : "Falta que entre: usa su contraseña de siempre y, la primera vez, la clave que le diste."}</p>}
                  </div>
                  {can && roles.length > 1 && (
                    <select aria-label="Rol" className="rounded-md border bg-card px-2 py-1 text-sm" value={m.role} onChange={(e) => roleM.mutate({ id: m.id, role: e.target.value as TeamRole })}>
                      {[m.role, ...roles.filter((x) => x !== m.role)].map((x) => <option key={x} value={x} disabled={x !== m.role && isFull(x, m.role)}>{ROLE_LABEL[x]}{x !== m.role && isFull(x, m.role) ? " (completo)" : ""}</option>)}
                    </select>
                  )}
                  {can && <button className="btn-ghost" onClick={() => { setNameFor(nameFor === m.id ? null : m.id); setEditName(m.name); }}><Pencil size={15} /> Nombre</button>}
                  {manage && m.waiting !== "late" && <SendAccess who={{ name: m.name, email: m.email, role: ROLE_LABEL[m.role], waiting: !!m.waiting }} />}
                  {can && <button className="btn-ghost" onClick={() => { setPwFor(pwFor === m.id ? null : m.id); setNewPw(""); }}><KeyRound size={15} /> Nueva contraseña</button>}
                  {manage && <button className="grid h-9 w-9 place-items-center rounded-lg bg-destructive text-background" aria-label={`${m.waiting ? "Cancelar la invitación" : "Eliminar acceso"} de ${m.email}`} onClick={() => setToDelete({ id: m.id, email: m.name || m.email, waiting: !!m.waiting })}><Trash2 size={15} /></button>}
                  {!can && m.role === "owner" && <span className="text-xs text-muted-foreground">Cuenta protegida</span>}
                </div>
                {nameFor === m.id && (
                  <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); nameM.mutate(m.id); }}>
                    <input className="adm-field min-w-[200px] flex-1" placeholder="Nombre y apellido" aria-label="Nombre" maxLength={60} value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                    <button className="btn-fire" disabled={nameM.isPending || editName.trim().length < 2}>Guardar</button>
                  </form>
                )}
                {pwFor === m.id && (
                  <div className="flex flex-wrap gap-2">
                    <div className="flex-1 min-w-[200px]"><PasswordField value={newPw} onChange={setNewPw} placeholder="Contraseña temporal (mín. 8)" /></div>
                    <button className="btn-fire" disabled={pwM.isPending || newPw.length < 8} onClick={() => pwM.mutate(m.id)}>Asignar</button>
                    <p className="w-full text-xs text-muted-foreground">{PASSWORD_HINT}</p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {ready && <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-[var(--card2)] p-4" role="status"><p className="min-w-0 flex-[1_1_240px]"><b>{ready.waiting ? `${ready.name} ya tenía una cuenta con ese correo.` : `La cuenta de ${ready.name} está lista.`}</b><span className="block text-sm text-muted-foreground">{ready.waiting ? "Entra con su contraseña de siempre y, solo la primera vez, escribe la clave que acabas de poner. Dásela en persona o por llamada; vence en 7 días. Si no recuerda su contraseña, que use «¿Olvidaste tu contraseña?»." : "Envíale el link y su correo. La contraseña no va en el mensaje: dásela en persona o por llamada."}</span></p><SendAccess who={ready} className="btn-fire sm" /><button type="button" className="btn-ghost sm" onClick={() => setReady(null)}>Listo</button></div>}
      {roles.length > 0 && (
        <form className="space-y-3 rounded-xl border p-4" onSubmit={(e) => { e.preventDefault(); if (name.trim().length < 2) { toast.error("Escribe el nombre del empleado"); return; } if (pw.length < 8) { toast.error("La contraseña temporal debe tener al menos 8 caracteres"); return; } add.mutate(); }}>
          <h3 className="flex items-center gap-2 text-base"><UserPlus size={17} /> Crear acceso</h3>
          {full ? <p className="text-sm text-muted-foreground">Ya se usaron todas las cuentas disponibles. Elimina una para crear otra.</p> : <>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="adm-field" placeholder="Nombre y apellido" aria-label="Nombre del empleado" maxLength={60} value={name} onChange={(e) => setNewName(e.target.value)} />
              <input className="adm-field" type="email" placeholder="Correo del empleado" aria-label="Correo del empleado" value={email} onChange={(e) => setEmail(e.target.value)} />
              <PasswordField value={pw} onChange={setPwd} placeholder="Contraseña temporal" />
              <select className="adm-field" aria-label="Rol" value={role} onChange={(e) => setR(e.target.value as TeamRole)}>
                {roles.map((x) => <option key={x} value={x} disabled={isFull(x)}>{ROLE_LABEL[x]}{isFull(x) ? " (completo)" : ""}</option>)}
              </select>
            </div>
            <p className="text-xs text-muted-foreground">{PASSWORD_HINT} {DESC[role]} El empleado podrá cambiar su contraseña en "Mi cuenta".</p>
            <button className="btn-fire" disabled={add.isPending}>{add.isPending ? "Creando…" : "Crear acceso"}</button>
          </>}
        </form>
      )}
      <ConfirmDialog open={!!toDelete} title={toDelete?.waiting ? "¿Cancelar la invitación?" : "¿Eliminar este acceso?"} text={toDelete ? `La cuenta de ${toDelete.email} ya no podrá entrar al panel de ${brandName}.` : ""}
        onCancel={() => setToDelete(null)} onConfirm={() => { if (toDelete) delM.mutate(toDelete.id); setToDelete(null); }} />
    </section>
  );
}
