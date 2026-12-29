import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Activity, BadgeDollarSign, Boxes, Building2, ChevronDown, FlaskConical, Globe2, History, Image as ImageIcon, Inbox, LayoutDashboard, FileSpreadsheet, Percent, LogOut, PanelLeft, PanelTop, Megaphone, Menu as MenuIcon, ReceiptText, Settings2, ShieldCheck, Users as UsersIcon, Wallet, X, type LucideIcon } from "lucide-react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { CenterPage, Logo } from "@/components/app/Pages";
import { Defs } from "@/components/admin/charts";
import { Drop, keep, read } from "@/components/admin/Drop";
import { LoginForm } from "@/components/admin/LoginForm";
import { appClient } from "@/lib/app-client";
import { usePlatform } from "./shared";

export const SUPER_TABS = ["dashboard", "reportes", "mapa", "bitacora", "restaurantes", "usuarios", "interesados", "pagos", "historial", "precios", "promos", "comisiones", "modulos", "seguridad", "contacto", "ingreso", "pruebas", "sistema"] as const;
export type SuperTab = (typeof SUPER_TABS)[number];
const INFO: Record<SuperTab, [string, LucideIcon]> = {
  dashboard: ["Dashboard", LayoutDashboard], reportes: ["Reportes", FileSpreadsheet], comisiones: ["Comisiones", Percent], mapa: ["Mapa en vivo", Globe2], bitacora: ["Bitácora", History], restaurantes: ["Restaurantes", Building2], usuarios: ["Usuarios", UsersIcon], interesados: ["Interesados", Inbox],
  pagos: ["Pagos por confirmar", Wallet], historial: ["Historial de pagos", ReceiptText], precios: ["Planes y precios", BadgeDollarSign], promos: ["Promociones", Megaphone], modulos: ["Módulos", Boxes], seguridad: ["Seguridad", ShieldCheck], contacto: ["Cobros y contacto", Settings2], ingreso: ["Pantalla de ingreso", ImageIcon], sistema: ["Sistema", Activity], pruebas: ["Datos de prueba", FlaskConical],
};
/** Side menu, the main one. */
const SIDE: [string, SuperTab[]][] = [["", ["dashboard", "reportes"]], ["Operación", ["mapa", "bitacora"]], ["Clientes", ["restaurantes", "usuarios", "interesados"]], ["Dinero", ["pagos", "historial", "precios", "promos", "comisiones"]], ["Plataforma", ["modulos", "seguridad", "contacto", "ingreso", "sistema", "pruebas"]]];
/** The same sections for those who prefer the menu at the top. */
const GROUPS: [string, SuperTab[]][] = [["Dashboard", ["dashboard"]], ["Restaurantes", ["restaurantes", "usuarios", "interesados"]], ["Pagos", ["pagos", "historial", "precios", "promos", "comisiones"]], ["Mapa en vivo", ["mapa"]], ["Reportes", ["reportes"]], ["Sistema", ["sistema", "seguridad", "bitacora", "modulos", "contacto", "ingreso", "pruebas"]]];
const LOOKS = [["marca", "Marca", "#FF6A33"], ["dark", "Oscuro", "#10131A"], ["light", "Claro", "#FFFFFF"]] as const;
type Look = (typeof LOOKS)[number][0];

/** The only Super Admin of MenuYApp: the whole platform, and inside «Restaurantes» everything of each company. */
export function SuperFrame({ at, title, children }: { at: SuperTab; title?: string; children: ReactNode }) {
  const [s, setS] = useState<"loading" | "in" | "out" | "no">("loading");
  useEffect(() => { appClient.auth.getUser().then(({ data }) => setS(!data.user ? "out" : data.superadmin ? "in" : "no")).catch(() => setS("out")); }, []);
  if (s === "loading") return <CenterPage><p>Cargando…</p></CenterPage>;
  if (s === "no") return <CenterPage><h1>Esta zona es del equipo de MenuYApp</h1><a className="btn-fire" href="/ingresar">Ir a mis restaurantes</a></CenterPage>;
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
  const [look, setLook] = useState<Look>(() => read("my:super:look", ["marca", "dark", "light"], "dark"));
  const [menu, setMenu] = useState<"lado" | "arriba">(() => read("my:super:menu", ["lado", "arriba"], "lado")), side = menu === "lado";
  const flip = () => { const m = side ? "arriba" : "lado"; setMenu(m); keep("my:super:menu", m); };
  useLayoutEffect(() => { document.documentElement.dataset["theme"] = look; keep("my:super:look", look); }, [look]);
  useEffect(() => () => { delete document.documentElement.dataset["theme"]; }, []);
  const go = (k: SuperTab) => { setOpen(false); if (home) void nav({ to: "/superadmin", search: { tab: k } }); else window.location.assign(`/superadmin?tab=${k}`); scrollTo({ top: 0, behavior: "instant" }); };
  const badge: Partial<Record<SuperTab, number>> = { interesados: q.data?.leads.filter((l) => l.status === "new").length ?? 0, pagos: q.data?.pending.filter((p) => p.method !== "wompi").length ?? 0 };
  const count = (list: SuperTab[]) => list.reduce((n, k) => n + (badge[k] ?? 0), 0), n = (v: number) => v > 0 && <i className="pf-n">{v}</i>;
  const item = (k: SuperTab, after?: () => void) => { const [label, I] = INFO[k]; return <button key={k} type="button" className={`it ${at === k ? "on" : ""}`} aria-current={at === k ? "page" : undefined} onClick={() => { after?.(); go(k); }}><I size={18} />{label}{n(badge[k] ?? 0)}</button>; };
  const looks = <div className="pf-looks" role="group" aria-label="Tema">{LOOKS.map(([k, l, c]) => <button key={k} type="button" className={look === k ? "on" : ""} aria-pressed={look === k} aria-label={l} onClick={() => setLook(k)}><i style={{ background: c }} /><span>{l}</span></button>)}</div>;
  const swap = <button type="button" className="pf-swap" onClick={flip} title={side ? "Pasar el menú arriba" : "Pasar el menú al lado"}>{side ? <PanelTop size={18} /> : <PanelLeft size={18} />}<span>{side ? "Menú arriba" : "Menú al lado"}</span></button>;
  return (
    <div className={`pf ${side ? "side" : ""}`}><Defs />
      <nav className={`pf-side ${open ? "open" : ""}`} aria-label="Menú del Súper Admin"><header><a href="/" aria-label="MenuYApp, inicio"><Logo dark /></a><button type="button" className="icon-btn" aria-label="Cerrar menú" onClick={() => setOpen(false)}><X size={20} /></button></header>
        <div className="pf-list">{SIDE.map(([g, list]) => <Fragment key={g}>{g && <small>{g}</small>}{list.map((k) => item(k))}</Fragment>)}</div>
        <footer>{looks}<div>{swap}<button type="button" onClick={() => onOut()}><LogOut size={18} /><span>Cerrar sesión</span></button></div></footer></nav>
      {open && <div className="pf-shade" onClick={() => setOpen(false)} />}
      <header className="pf-top"><div><a href="/" aria-label="MenuYApp, inicio"><Logo dark={look !== "light"} /></a>
        <nav className="pf-nav" aria-label="Súper Admin">{GROUPS.map(([g, list]) => list.length === 1 ? <button key={g} type="button" className={at === list[0] ? "on" : ""} aria-current={at === list[0] ? "page" : undefined} onClick={() => go(list[0]!)}>{g}</button>
          : <Drop key={g} on={list.includes(at)} label={<>{g}{n(count(list))}<ChevronDown size={15} /></>}>{(close) => list.map((k) => item(k, close))}</Drop>)}</nav>
        {looks}{swap}<button type="button" className="pf-out icon-btn" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={() => onOut()}><LogOut size={19} /></button>
        <button type="button" className="pf-burger icon-btn" aria-label="Menú" aria-expanded={open} onClick={() => setOpen(true)}><MenuIcon size={21} /></button></div></header>
      <main className="pf-main adm">{!title && at !== "dashboard" && <h1>{INFO[at][0]}</h1>}{children}</main>
      {idle.left != null && <div className="overlay" role="presentation"><section className="su-idle" role="alertdialog" aria-modal="true" aria-label="Sesión por cerrarse"><h2>¿Sigues ahí?</h2><p>Por seguridad cerramos tu sesión en {idle.left} segundos.</p><div className="su-end"><button type="button" className="btn-fire" autoFocus onClick={idle.stay}>Seguir conectado</button><button type="button" className="btn-ghost" onClick={() => onOut()}>Salir</button></div></section></div>}
    </div>
  );
}

