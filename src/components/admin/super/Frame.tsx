import { useEffect, useRef, useState, type ReactNode } from "react";
import { Activity, BadgeDollarSign, Boxes, Building2, Globe2, History, Inbox, LayoutDashboard, FileSpreadsheet, Percent, LogOut, Megaphone, Menu as MenuIcon, ReceiptText, Settings2, ShieldCheck, Users as UsersIcon, Wallet, type LucideIcon } from "lucide-react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { CenterPage, Logo } from "@/components/app/Pages";
import { LoginForm } from "@/components/admin/LoginForm";
import { appClient } from "@/lib/app-client";
import { usePlatform } from "./shared";

export const SUPER_TABS = ["dashboard", "reportes", "mapa", "bitacora", "restaurantes", "usuarios", "interesados", "pagos", "historial", "precios", "promos", "comisiones", "modulos", "seguridad", "contacto", "sistema"] as const;
export type SuperTab = (typeof SUPER_TABS)[number];
const INFO: Record<SuperTab, [string, LucideIcon]> = {
  dashboard: ["Dashboard", LayoutDashboard], reportes: ["Reportes", FileSpreadsheet], comisiones: ["Comisiones", Percent], mapa: ["Mapa en vivo", Globe2], bitacora: ["Bitácora", History], restaurantes: ["Restaurantes", Building2], usuarios: ["Usuarios", UsersIcon], interesados: ["Interesados", Inbox],
  pagos: ["Pagos por confirmar", Wallet], historial: ["Historial de pagos", ReceiptText], precios: ["Planes y precios", BadgeDollarSign], promos: ["Promociones", Megaphone], modulos: ["Módulos", Boxes], seguridad: ["Seguridad", ShieldCheck], contacto: ["Cobros y contacto", Settings2], sistema: ["Sistema", Activity],
};
const GROUPS: [string, SuperTab[]][] = [["", ["dashboard", "reportes"]], ["Operación", ["mapa", "bitacora"]], ["Clientes", ["restaurantes", "usuarios", "interesados"]], ["Dinero", ["pagos", "historial", "precios", "promos", "comisiones"]], ["Plataforma", ["modulos", "seguridad", "contacto", "sistema"]]];

/** The only Super Admin of MenuyApp: the whole platform, and inside «Restaurantes» everything of each company. */
export function SuperFrame({ at, title, children }: { at: SuperTab; title?: string; children: ReactNode }) {
  const [s, setS] = useState<"loading" | "in" | "out" | "no">("loading");
  useEffect(() => { appClient.auth.getUser().then(({ data }) => setS(!data.user ? "out" : data.superadmin ? "in" : "no")).catch(() => setS("out")); }, []);
  if (s === "loading") return <CenterPage><p>Cargando…</p></CenterPage>;
  if (s === "no") return <CenterPage><h1>Esta zona es del equipo de MenuyApp</h1><a className="btn-fire" href="/ingresar">Ir a mis restaurantes</a></CenterPage>;
  return s === "in" ? <Frame at={at} title={title} onOut={(idle) => { void appClient.auth.signOut(idle).then(() => setS("out")); }}>{children}</Frame> : <LoginForm next="/ingresar" onIn={(r) => setS(r.superadmin ? "in" : "no")} />;
}

const IDLE = 38 * 60_000, GRACE = 120;
/** The page keeps asking for live data, so only the person's own movements count as use. */
function useIdle(onOut: (idle: boolean) => void) {
  const last = useRef(Date.now()), [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const move = () => { if (Date.now() - last.current < IDLE) last.current = Date.now(); };
    const names = ["pointerdown", "keydown", "wheel", "touchstart"] as const; names.forEach((n) => addEventListener(n, move, { passive: true }));
    const t = setInterval(() => { const over = Date.now() - last.current - IDLE; if (over < 0) setLeft(null); else if (over > GRACE * 1000) { clearInterval(t); onOut(true); } else setLeft(Math.ceil(GRACE - over / 1000)); }, 1000);
    return () => { clearInterval(t); names.forEach((n) => removeEventListener(n, move)); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { left, stay: () => { last.current = Date.now(); setLeft(null); } };
}
function Frame({ at, title, onOut, children }: { at: SuperTab; title?: string | undefined; onOut: (idle?: boolean) => void; children: ReactNode }) {
  const nav = useNavigate(), home = useRouterState({ select: (s) => s.location.pathname === "/superadmin" });
  const q = usePlatform(), [open, setOpen] = useState(false), idle = useIdle(onOut);
  useEffect(() => { document.documentElement.dataset["theme"] = "light"; return () => { delete document.documentElement.dataset["theme"]; }; }, []);
  const badge: Partial<Record<SuperTab, number>> = { interesados: q.data?.leads.filter((l) => l.status === "new").length ?? 0, pagos: q.data?.pending.filter((p) => p.method !== "wompi").length ?? 0 };
  return (
    <div className="pf">
      <button type="button" className="pf-open icon-btn" onClick={() => setOpen(!open)} aria-label="Menú" aria-expanded={open}><MenuIcon size={20} /></button>
      {open && <div className="pf-shade" onClick={() => setOpen(false)} />}
      <nav className={`pf-side ${open ? "open" : ""}`} aria-label="Super Admin"><a href="/"><Logo dark /></a>
        {GROUPS.map(([g, list]) => <div key={g} className="pf-group">{g && <small>{g}</small>}{list.map((k) => { const [label, I] = INFO[k]; return <button key={k} type="button" className={at === k ? "on" : ""} aria-current={at === k ? "page" : undefined} onClick={() => { setOpen(false); if (home) void nav({ to: "/superadmin", search: { tab: k } }); else window.location.assign(`/superadmin?tab=${k}`); scrollTo({ top: 0, behavior: "instant" }); }}><I size={18} />{label}{!!badge[k] && <i>{badge[k]}</i>}</button>; })}</div>)}
        <button type="button" className="mt-auto" onClick={() => onOut()}><LogOut size={18} />Cerrar sesión</button></nav>
      <main className="pf-main adm">{!title && <h1>{INFO[at][0]}</h1>}{children}</main>
      {idle.left != null && <div className="overlay" role="presentation"><section className="su-idle" role="alertdialog" aria-modal="true" aria-label="Sesión por cerrarse"><h2>¿Sigues ahí?</h2><p>Por seguridad cerramos tu sesión en {idle.left} segundos.</p><div className="su-end"><button type="button" className="btn-fire" autoFocus onClick={idle.stay}>Seguir conectado</button><button type="button" className="btn-ghost" onClick={() => onOut()}>Salir</button></div></section></div>}
    </div>
  );
}

