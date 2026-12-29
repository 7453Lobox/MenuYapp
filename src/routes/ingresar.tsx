import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, CircleUserRound, LogOut, Plus, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { CenterPage } from "@/components/app/Pages";
import { LoginForm } from "@/components/admin/LoginForm";
import { appClient } from "@/lib/app-client";
import type { MyRestaurant } from "@/lib/session.server";
import { ROLE_LABEL } from "@/lib/team-rules";

const NOTE: Record<string, string> = {
  cancelado: "No se completó el ingreso. Puedes intentarlo de nuevo.", vencido: "El ingreso tardó demasiado. Intenta de nuevo.", espera: "Demasiados intentos. Espera unos minutos.",
  "sin-correo": "Ese proveedor no compartió tu correo. Entra con tu correo y contraseña.", "sin-datos": "El proveedor no envió tus datos. Intenta de nuevo.",
  bloqueada: "Esta cuenta está bloqueada. Escríbenos y te ayudamos.",
  "usa-clave": "Ya tienes una cuenta con ese correo. Entra con tu contraseña.", fallo: "No se pudo completar el ingreso. Intenta de nuevo o usa tu contraseña.",
};
export const Route = createFileRoute("/ingresar")({
  ssr: false, validateSearch: z.object({ aviso: z.string().optional(), muestra: z.coerce.number().optional().catch(undefined) }),
  head: () => ({ meta: [{ title: "Ingresar · MenuYApp" }, { name: "robots", content: "noindex" }] }),
  component: () => Route.useSearch().muestra ? <LoginForm sample next="/ingresar" footer={<p>¿Aún no tienes tu menú? <a href="/crear">Créalo gratis</a></p>} /> : <SignIn />,
});
type Me = { name: string; superadmin: boolean; restaurants: MyRestaurant[] };

function SignIn() {
  const { aviso } = Route.useSearch();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  /** One restaurant: straight to its panel. */
  const enter = (r: Me, direct: boolean) => { if (direct && !r.superadmin && r.restaurants.length === 1) { window.location.replace(`/panel/${r.restaurants[0]!.slug}`); return; } setMe(r); };
  useEffect(() => { appClient.auth.getUser().then(({ data: d }) => { if (d.user) enter({ name: d.user.name || d.user.email, superadmin: d.superadmin, restaurants: d.restaurants }, true); else setMe(null); }).catch(() => setMe(null)); }, []);
  if (me === undefined) return <CenterPage><p>Cargando…</p></CenterPage>;
  if (!me) return <LoginForm next="/ingresar" onIn={(r) => enter({ name: "", ...r }, true)} footer={<>{aviso && NOTE[aviso] && <p className="auth-note" role="alert">{NOTE[aviso]}</p>}<p>¿Aún no tienes tu menú? <a href="/crear">Créalo gratis</a></p></>} />;
  return (
    <CenterPage>
      <h1>{me.name ? `Hola, ${me.name.split(" ")[0]}` : "Elige a dónde entrar"}</h1>
      <div className="grid gap-2 text-left">
        {me.superadmin && <a className="pick" href="/superadmin"><ShieldCheck size={20} /><span><b>Super Admin</b><small>Todos los restaurantes</small></span><ArrowRight size={18} /></a>}
        {me.restaurants.map((r) => <a key={r.slug} className="pick" href={`/panel/${r.slug}`}><span><b>{r.name}</b><small>{ROLE_LABEL[r.role]}</small></span><ArrowRight size={18} /></a>)}
        <a className="pick" href="/mi-cuenta"><CircleUserRound size={20} /><span><b>Mi cuenta</b><small>Tus datos, tu plan y tus sesiones</small></span><ArrowRight size={18} /></a>
        <a className="pick" href="/crear"><Plus size={20} /><span><b>Crear un restaurante</b><small>Prueba gratis, sin tarjeta</small></span><ArrowRight size={18} /></a>
      </div>
      <button type="button" className="auth-link" onClick={() => { void appClient.auth.signOut().then(() => setMe(null)); }}><LogOut size={15} /> Cerrar sesión</button>
    </CenterPage>
  );
}
