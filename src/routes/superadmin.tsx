import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Activity, BadgeDollarSign, Boxes, Building2, Globe2, History, Inbox, LayoutDashboard, FileSpreadsheet, Percent, LogOut, Megaphone, Menu as MenuIcon, ReceiptText, Settings2, ShieldCheck, Users as UsersIcon, Wallet, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { CenterPage, Logo } from "@/components/app/Pages";
import { LoginForm } from "@/components/admin/LoginForm";
import { PricingPanel } from "@/components/admin/PricingPanel";
import { PromosPanel } from "@/components/admin/PromosPanel";
import { ProviderPanel } from "@/components/admin/ProviderPanel";
import { Dashboard } from "@/components/admin/super/Dashboard";
import { LogView } from "@/components/admin/super/LogView";
import { MapView, VIEWS } from "@/components/admin/super/MapView";
import { Commissions } from "@/components/admin/super/Commissions";
import { Reports } from "@/components/admin/super/Reports";
import { REPORTS, type ReportId } from "@/lib/reports";
import { Security, Users } from "@/components/admin/super/People";
import { Modules, Payments, System } from "@/components/admin/super/Platform";
import { Restaurants } from "@/components/admin/super/Restaurants";
import { date, PLATFORM, usePlatform } from "@/components/admin/super/shared";
import { appClient } from "@/lib/app-client";
import { confirmPayment } from "@/lib/billing.functions";
import { filterSchema } from "@/lib/control";
import { country } from "@/lib/country";
import { fmt } from "@/lib/money";
import { platformAdmin, type LeadRow } from "@/lib/platform.functions";
import css from "@/super.css?url";

const TABS = ["dashboard", "reportes", "mapa", "bitacora", "restaurantes", "usuarios", "interesados", "pagos", "historial", "precios", "promos", "comisiones", "modulos", "seguridad", "contacto", "sistema"] as const;
type Tab = (typeof TABS)[number];
const INFO: Record<Tab, [string, LucideIcon]> = {
  dashboard: ["Dashboard", LayoutDashboard], reportes: ["Reportes", FileSpreadsheet], comisiones: ["Comisiones", Percent], mapa: ["Mapa en vivo", Globe2], bitacora: ["Bitácora", History], restaurantes: ["Restaurantes", Building2], usuarios: ["Usuarios", UsersIcon], interesados: ["Interesados", Inbox],
  pagos: ["Pagos por confirmar", Wallet], historial: ["Historial de pagos", ReceiptText], precios: ["Planes y precios", BadgeDollarSign], promos: ["Promociones", Megaphone], modulos: ["Módulos", Boxes], seguridad: ["Seguridad", ShieldCheck], contacto: ["Cobros y contacto", Settings2], sistema: ["Sistema", Activity],
};
const GROUPS: [string, Tab[]][] = [["", ["dashboard", "reportes"]], ["Operación", ["mapa", "bitacora"]], ["Clientes", ["restaurantes", "usuarios", "interesados"]], ["Dinero", ["pagos", "historial", "precios", "promos", "comisiones"]], ["Plataforma", ["modulos", "seguridad", "contacto", "sistema"]]];
const { tz: _tz, ...FILTER } = filterSchema.shape;
const search = z.object({ tab: z.enum(TABS).optional().catch(undefined), ref: z.string().max(80).optional().catch(undefined), ver: z.enum(VIEWS).optional().catch(undefined), src: z.enum(["cambios", "visitas"]).optional().catch(undefined), rep: z.enum(Object.keys(REPORTS) as [ReportId, ...ReportId[]]).optional().catch(undefined) })
  .and(z.object(Object.fromEntries(Object.entries(FILTER).map(([k, v]) => [k, (v as z.ZodTypeAny).optional().catch(undefined)])) as unknown as { [K in keyof typeof FILTER]: z.ZodOptional<(typeof FILTER)[K]> }));
export const Route = createFileRoute("/superadmin")({
  ssr: false, validateSearch: search,
  head: () => ({ meta: [{ title: "Super Admin · MenuyApp" }, { name: "robots", content: "noindex" }], links: [{ rel: "stylesheet", href: css }] }),
  component: Gate,
});

function Gate() {
  const [s, setS] = useState<"loading" | "in" | "out" | "no">("loading");
  const check = () => appClient.auth.getUser().then(({ data }) => setS(!data.user ? "out" : data.superadmin ? "in" : "no")).catch(() => setS("out"));
  useEffect(() => { void check(); }, []);
  if (s === "loading") return <CenterPage><p>Cargando…</p></CenterPage>;
  if (s === "no") return <CenterPage><h1>Esta zona es del equipo de MenuyApp</h1><a className="btn-fire" href="/ingresar">Ir a mis restaurantes</a></CenterPage>;
  return s === "in" ? <Panel onOut={(idle) => { void appClient.auth.signOut(idle).then(() => setS("out")); }} /> : <LoginForm next="/ingresar" onIn={(r) => setS(r.superadmin ? "in" : "no")} />;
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
function Panel({ onOut }: { onOut: (idle?: boolean) => void }) {
  const { tab, ref } = Route.useSearch(), nav = Route.useNavigate(), at: Tab = tab ?? (ref ? "pagos" : "dashboard");
  const q = usePlatform(), [open, setOpen] = useState(false), idle = useIdle(onOut);
  useEffect(() => { document.documentElement.dataset["theme"] = "light"; return () => { delete document.documentElement.dataset["theme"]; }; }, []);
  const badge: Partial<Record<Tab, number>> = { interesados: q.data?.leads.filter((l) => l.status === "new").length ?? 0, pagos: q.data?.pending.filter((p) => p.method !== "wompi").length ?? 0 };
  const wait = !q.data && (["restaurantes", "interesados", "pagos"] as Tab[]).includes(at);
  return (
    <div className="pf">
      <button type="button" className="pf-open icon-btn" onClick={() => setOpen(!open)} aria-label="Menú" aria-expanded={open}><MenuIcon size={20} /></button>
      {open && <div className="pf-shade" onClick={() => setOpen(false)} />}
      <nav className={`pf-side ${open ? "open" : ""}`} aria-label="Super Admin"><a href="/"><Logo dark /></a>
        {GROUPS.map(([g, list]) => <div key={g} className="pf-group">{g && <small>{g}</small>}{list.map((k) => { const [label, I] = INFO[k]; return <button key={k} type="button" className={at === k ? "on" : ""} aria-current={at === k ? "page" : undefined} onClick={() => { setOpen(false); void nav({ search: { tab: k } }); scrollTo({ top: 0, behavior: "instant" }); }}><I size={18} />{label}{!!badge[k] && <i>{badge[k]}</i>}</button>; })}</div>)}
        <button type="button" className="mt-auto" onClick={() => onOut()}><LogOut size={18} />Cerrar sesión</button></nav>
      <main className="pf-main adm"><h1>{INFO[at][0]}</h1>
        {wait ? <p>{q.isError ? "No se pudo cargar. Revisa tu conexión." : "Cargando…"}</p> : at === "dashboard" ? <Dashboard /> : at === "reportes" ? <Reports /> : at === "comisiones" ? <Commissions /> : at === "mapa" ? <MapView /> : at === "bitacora" ? <LogView /> : at === "restaurantes" ? <Restaurants list={q.data!.restaurants} /> : at === "usuarios" ? <Users /> : at === "interesados" ? <Leads list={q.data!.leads} />
          : at === "pagos" ? <Pending highlight={ref} /> : at === "historial" ? <Payments /> : at === "precios" ? <PricingPanel /> : at === "promos" ? <PromosPanel /> : at === "modulos" ? <Modules /> : at === "seguridad" ? <Security /> : at === "contacto" ? <ProviderPanel /> : <System />}
      </main>
      {idle.left != null && <div className="overlay" role="presentation"><section className="su-idle" role="alertdialog" aria-modal="true" aria-label="Sesión por cerrarse"><h2>¿Sigues ahí?</h2><p>Por seguridad cerramos tu sesión en {idle.left} segundos.</p><div className="su-end"><button type="button" className="btn-fire" autoFocus onClick={idle.stay}>Seguir conectado</button><button type="button" className="btn-ghost" onClick={() => onOut()}>Salir</button></div></section></div>}
    </div>
  );
}

const KIND: Record<string, string> = { llave: "Llave en Mano", multi: "Multi-Sedes", ar: "3D y Realidad Aumentada", carta: "Envió su carta", duda: "Pregunta" };
const LEAD: Record<LeadRow["status"], string> = { new: "Nuevo", contacted: "Contactado", won: "Ganado", lost: "Perdido" };
function Leads({ list }: { list: LeadRow[] }) {
  const call = useServerFn(platformAdmin), qc = useQueryClient();
  const m = useMutation({ mutationFn: (d: { id: string; status: LeadRow["status"] }) => call({ data: { action: "lead", ...d } }), onSuccess: (r) => qc.setQueryData(PLATFORM, r), onError: (e) => toast.error(e.message) });
  if (!list.length) return <div className="ed-empty"><Inbox size={30} /><b>Aún no hay interesados</b><p>Aquí llegan quienes piden un diseño a medida desde la web.</p></div>;
  return <ul className="grid gap-3">{list.map((l) => { const digits = l.contact.replace(/\D/g, ""); return <li key={l.id} className="sa-card"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3>{l.name}{l.restaurant && ` · ${l.restaurant}`}</h3><p className="ed-help">{KIND[l.kind] ?? l.kind} · {country(l.country).name} · {date(l.createdAt)}</p></div>
    <select className="adm-field !w-40" aria-label={`Estado de ${l.name}`} value={l.status} onChange={(e) => m.mutate({ id: l.id, status: e.target.value as LeadRow["status"] })}>{Object.entries(LEAD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
    {l.message && <p className="whitespace-pre-wrap">{l.message}</p>}
    {l.contact.includes("@") ? <a className="btn-ghost sm w-fit" href={`mailto:${l.contact}`}>{l.contact}</a> : <a className="btn-ghost sm w-fit" href={`https://wa.me/${digits.length <= 10 ? country(l.country).dial : ""}${digits}`} target="_blank" rel="noopener noreferrer">WhatsApp {l.contact}</a>}</li>; })}</ul>;
}
function Pending({ highlight }: { highlight?: string | undefined }) {
  const q = usePlatform(), qc = useQueryClient(), confirm = useServerFn(confirmPayment), [ask, setAsk] = useState<string | null>(null);
  const m = useMutation({ mutationFn: (reference: string) => confirm({ data: { reference } }), onSuccess: () => { toast.success("Pago confirmado. El servicio ya quedó activo."); setAsk(null); void qc.invalidateQueries({ queryKey: PLATFORM }); }, onError: (e) => toast.error(e.message) });
  const list = [...(q.data?.pending ?? [])].sort((a, b) => Number(b.reference === highlight) - Number(a.reference === highlight));
  if (!list.length) return <div className="ed-empty"><Wallet size={30} /><b>No hay pagos por confirmar</b><p>Los pagos por Wompi se confirman solos.</p></div>;
  return <ul className="grid gap-3">{list.map((p) => <li key={p.reference} className={`sa-card ${p.reference === highlight ? "ring-2 ring-[var(--primary)]" : ""}`}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3>{p.restaurant} · {fmt(p.amount)}</h3><p className="ed-help">{p.concept} · {p.method} · {date(p.createdAt)} · {p.reference}</p></div>
    {p.method === "wompi" ? <small>Esperando a Wompi</small> : ask === p.reference ? <div className="flex items-center gap-2"><span className="text-sm">¿Ya viste el dinero en tu cuenta?</span><button type="button" className="btn-fire sm" disabled={m.isPending} onClick={() => m.mutate(p.reference)}>Sí, confirmar</button><button type="button" className="btn-ghost sm" onClick={() => setAsk(null)}>No</button></div> : <button type="button" className="btn-fire sm" onClick={() => setAsk(p.reference)}>Confirmar pago</button>}</div></li>)}</ul>;
}
