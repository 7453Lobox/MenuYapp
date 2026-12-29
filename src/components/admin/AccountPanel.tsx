import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ImageUp, LogOut, Monitor, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { MyPassword } from "@/components/admin/MyPassword";
import { PasswordField } from "@/components/admin/PasswordField";
import { Avatar } from "@/components/admin/RestaurantPanel";
import { readPhoto } from "@/components/admin/readImage";
import { CLOSE_PHRASE, myAccount, type AccountInput, type MyAccount } from "@/lib/account.functions";
import { daysLeft } from "@/lib/billing";
import { STATE_LABEL } from "@/lib/service";
import { canEditMenu, ROLE_LABEL } from "@/lib/team-rules";
import { countryName } from "@/lib/visits";

const KEY = ["account"] as const, PLAN: Record<string, string> = { esencial: "Esencial", pro: "Pro", multi: "Multi-Sedes" }, VIA: Record<string, string> = { google: "Google", facebook: "Facebook", apple: "Apple" };
const date = (v: string) => new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
const seen = (v: string | null) => (v ? new Date(v).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
export function useAccount() { const call = useServerFn(myAccount); return useQuery({ queryKey: KEY, queryFn: async () => { const r = await call({ data: { action: "get" } }); if ("closed" in r) throw new Error("Sesión cerrada"); return r; }, staleTime: 60_000 }); }

/** Profile, restaurants, sessions and closing of the account. The same inside the panel and in /mi-cuenta. */
export function AccountPanel({ here, onClosed }: { here?: string; onClosed: () => void }) {
  const q = useAccount(), a = q.data;
  if (!a) return <p>{q.isError ? "No se pudo cargar tu cuenta. Revisa tu conexión." : "Cargando…"}</p>;
  return <div className="ac"><Profile key={a.email} a={a} /><Places a={a} here={here} /><Email a={a} />{a.hasPassword ? <section><MyPassword /></section> : <section><h2>Contraseña</h2><p>Entras con {a.providers.map((p) => VIA[p] ?? p).join(" y ")}. Si quieres también una contraseña, pídela en «¿Olvidaste tu contraseña?» al ingresar.</p></section>}<Sessions a={a} />{!a.superadmin && <Close a={a} onClosed={onClosed} />}</div>;
}
function useAct(done: string, after?: () => void) {
  const call = useServerFn(myAccount), qc = useQueryClient();
  return useMutation({ mutationFn: (data: AccountInput) => call({ data }), onSuccess: (r) => { if ("closed" in r) return; qc.setQueryData(KEY, r); void qc.invalidateQueries({ queryKey: ["my-role"] }); toast.success(done); after?.(); }, onError: (e) => toast.error(e.message) });
}
function Profile({ a }: { a: MyAccount }) {
  const [d, setD] = useState({ name: a.name, phone: a.phone, photo: a.photo }), m = useAct("Perfil guardado");
  const pick = (f: File | undefined) => { if (f) readPhoto(f, 240).then((photo) => setD((x) => ({ ...x, photo }))).catch((e: Error) => toast.error(e.message)); };
  const changed = d.name !== a.name || d.phone !== a.phone || d.photo !== a.photo;
  return <section><h2>Mi perfil</h2><form onSubmit={(e) => { e.preventDefault(); m.mutate({ action: "save", ...d }); }}>
    <div className="ac-face"><Avatar name={d.name || a.email} photo={d.photo} size={76} /><div><label className="btn-ghost sm cursor-pointer !flex"><ImageUp size={16} /> {d.photo ? "Cambiar foto" : "Subir foto"}<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} /></label>{d.photo && <button type="button" className="btn-ghost sm" onClick={() => setD({ ...d, photo: "" })}>Quitar</button>}</div></div>
    <label>Nombre y apellido<input className="adm-field" required minLength={2} maxLength={60} autoComplete="name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
    <label>Teléfono<input className="adm-field" type="tel" maxLength={24} autoComplete="tel" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} /></label>
    <button className="btn-fire" disabled={!changed || m.isPending}>{m.isPending ? "Guardando…" : "Guardar perfil"}</button></form>{a.since && <p>Tu cuenta existe desde el {date(a.since)}.</p>}</section>;
}
function Places({ a, here }: { a: MyAccount; here?: string | undefined }) {
  return <section><h2>Mis restaurantes</h2>{a.places.length ? <ul className="ac-places">{a.places.map((p) => { const left = p.until ? daysLeft(p.until) : null; return <li key={p.slug}>{p.logo ? <img src={p.logo} alt="" /> : <Avatar name={p.name} size={42} />}<span><b>{p.name}</b><small>{ROLE_LABEL[p.role]} · Plan {PLAN[p.plan] ?? p.plan} · {STATE_LABEL[p.state]}</small>{canEditMenu(p.role) && p.until && p.state !== "closed" && <small>{p.state === "trial" ? "Prueba hasta el" : "Pagado hasta el"} {date(p.until)}{left != null && left < 0 ? " (vencido)" : ""}</small>}</span>
    {p.slug !== here && <a className="btn-ghost sm" href={`/panel/${p.slug}`}>Abrir</a>}{canEditMenu(p.role) && <a className="btn-ghost sm" href={`/panel/${p.slug}?tab=suscripcion`}>Plan y pagos</a>}</li>; })}</ul> : <p>Aún no tienes restaurantes.</p>}<a className="btn-fire sm" href="/crear">Crear un restaurante</a></section>;
}
function Email({ a }: { a: MyAccount }) {
  const [email, setEmail] = useState(a.email), [password, setPassword] = useState(""), m = useAct("Correo cambiado. Desde ahora entras con el nuevo.", () => setPassword(""));
  useEffect(() => setEmail(a.email), [a.email]);
  return <section><h2>Correo para entrar</h2><form onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate({ action: "email", email, password }); }}><label>Correo<input className="adm-field" type="email" required maxLength={255} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
    {email.trim().toLowerCase() !== a.email && <><label>Tu contraseña actual<PasswordField value={password} onChange={setPassword} placeholder="Para confirmar que eres tú" autoComplete="current-password" /></label><p>Si entras con Google, Facebook o Apple, esa conexión se quita: vuelve a entrar con la cuenta del correo nuevo.</p><button className="btn-fire" disabled={!password || m.isPending}>{m.isPending ? "Cambiando…" : "Cambiar correo"}</button></>}</form></section>;
}
function Sessions({ a }: { a: MyAccount }) {
  const m = useAct("Sesión cerrada");
  return <section className="wide"><h2>Sesiones abiertas</h2><p>Los equipos donde tu cuenta está abierta. Si no reconoces alguno, ciérralo y cambia tu contraseña.</p><ul className="ac-sess">{a.sessions.map((s) => <li key={s.key}>{/iPhone|Android|celular/i.test(s.device) ? <Smartphone size={22} /> : <Monitor size={22} />}<span><b>{s.device || "Equipo sin identificar"}{s.me ? " · este equipo" : ""}</b><small>{[s.country && countryName(s.country), s.ip].filter(Boolean).join(" · ")} · último uso {seen(s.seen)}</small></span>{!s.me && <button type="button" className="btn-ghost sm" disabled={m.isPending} onClick={() => m.mutate({ action: "closeSession", key: s.key })}>Cerrar</button>}</li>)}</ul>
    {a.sessions.length > 1 && <button type="button" className="btn-ghost sm" disabled={m.isPending} onClick={() => m.mutate({ action: "closeOthers" })}><LogOut size={16} /> Cerrar todas las demás</button>}</section>;
}
function Close({ a, onClosed }: { a: MyAccount; onClosed: () => void }) {
  const call = useServerFn(myAccount), [open, setOpen] = useState(false), [password, setPassword] = useState(""), [phrase, setPhrase] = useState("");
  const m = useMutation({ mutationFn: () => call({ data: { action: "closeAccount", password, phrase: CLOSE_PHRASE } }), onSuccess: onClosed, onError: (e) => toast.error(e.message) });
  const alone = a.places.filter((p) => p.role === "owner" && p.owners === 1);
  return <section className="wide"><h2>Cerrar mi cuenta</h2><p>Se borran tu nombre, correo, teléfono y foto, y ya no podrás entrar.{alone.length > 0 && <> También se {alone.length === 1 ? "cierra el menú" : "cierran los menús"} de <b>{alone.map((p) => p.name).join(", ")}</b>, porque eres su único dueño.</>}</p>
    {!open ? <button type="button" className="btn-ghost sm ac-bad" onClick={() => setOpen(true)}>Quiero cerrar mi cuenta</button> : <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><label>Tu contraseña<PasswordField value={password} onChange={setPassword} placeholder="Contraseña actual" autoComplete="current-password" /></label><label>Escribe {CLOSE_PHRASE}<input className="adm-field" autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} /></label>
      <div className="flex flex-wrap gap-2"><button className="btn-ghost ac-bad" disabled={!password || phrase !== CLOSE_PHRASE || m.isPending}>{m.isPending ? "Cerrando…" : "Cerrar mi cuenta para siempre"}</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Conservarla</button></div></form>}</section>;
}
