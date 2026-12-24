import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { BadgeDollarSign, Building2, ExternalLink, History, Inbox, LogOut, Megaphone, Menu as MenuIcon, Plus, Search, Settings2, Wallet, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { CenterPage, Logo } from "@/components/app/Pages";
import { LoginForm } from "@/components/admin/LoginForm";
import { PasswordField } from "@/components/admin/PasswordField";
import { PricingPanel } from "@/components/admin/PricingPanel";
import { PromosPanel } from "@/components/admin/PromosPanel";
import { ProviderPanel } from "@/components/admin/ProviderPanel";
import { appClient } from "@/lib/app-client";
import { confirmPayment } from "@/lib/billing.functions";
import { daysLeft } from "@/lib/billing";
import { COUNTRIES, country } from "@/lib/country";
import { fmt } from "@/lib/money";
import { platformAdmin, type LeadRow, type RestaurantRow } from "@/lib/platform.functions";
import { STATE_LABEL } from "@/lib/service";
import { TEMPLATES } from "@/templates/registry";

const TABS = ["restaurantes", "interesados", "pagos", "precios", "promos", "contacto", "registro"] as const;
type Tab = (typeof TABS)[number];
const INFO: Record<Tab, [string, LucideIcon]> = { restaurantes: ["Restaurantes", Building2], interesados: ["Interesados", Inbox], pagos: ["Pagos por confirmar", Wallet], precios: ["Planes y precios", BadgeDollarSign], promos: ["Promociones", Megaphone], contacto: ["Cobros y contacto", Settings2], registro: ["Actividad", History] };
export const Route = createFileRoute("/superadmin")({
  ssr: false, validateSearch: z.object({ tab: z.enum(TABS).optional().catch(undefined), ref: z.string().max(80).optional() }),
  head: () => ({ meta: [{ title: "Super Admin · MenuyApp" }, { name: "robots", content: "noindex" }] }),
  component: Gate,
});
const KEY = ["platform"] as const;
const usePlatform = () => { const call = useServerFn(platformAdmin); return useQuery({ queryKey: KEY, queryFn: () => call({ data: { action: "get" } }), refetchInterval: 60_000 }); };
const date = (v: string) => (v ? new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }) : "—");

function Gate() {
  const [s, setS] = useState<"loading" | "in" | "out" | "no">("loading");
  const check = () => appClient.auth.getUser().then(({ data }) => setS(!data.user ? "out" : data.superadmin ? "in" : "no")).catch(() => setS("out"));
  useEffect(() => { void check(); }, []);
  if (s === "loading") return <CenterPage><p>Cargando…</p></CenterPage>;
  if (s === "no") return <CenterPage><h1>Esta zona es del equipo de MenuyApp</h1><a className="btn-fire" href="/ingresar">Ir a mis restaurantes</a></CenterPage>;
  return s === "in" ? <Panel onOut={() => { void appClient.auth.signOut().then(() => setS("out")); }} /> : <LoginForm next="/ingresar" onIn={(r) => setS(r.superadmin ? "in" : "no")} />;
}

function Panel({ onOut }: { onOut: () => void }) {
  const { tab, ref } = Route.useSearch(), nav = Route.useNavigate(), at: Tab = tab ?? (ref ? "pagos" : "restaurantes");
  const q = usePlatform(), [open, setOpen] = useState(false);
  const badge: Partial<Record<Tab, number>> = { interesados: q.data?.leads.filter((l) => l.status === "new").length ?? 0, pagos: q.data?.pending.filter((p) => p.method !== "wompi").length ?? 0 };
  return (
    <div className="pf">
      <button type="button" className="pf-open icon-btn" onClick={() => setOpen(!open)} aria-label="Menú" aria-expanded={open}><MenuIcon size={20} /></button>
      <nav className={`pf-side ${open ? "open" : ""}`} aria-label="Super Admin"><a href="/"><Logo dark /></a>
        {TABS.map((k) => { const [label, I] = INFO[k]; return <button key={k} type="button" className={at === k ? "on" : ""} aria-current={at === k ? "page" : undefined} onClick={() => { setOpen(false); void nav({ search: { tab: k } }); }}><I size={18} />{label}{!!badge[k] && <i>{badge[k]}</i>}</button>; })}
        <button type="button" className="mt-auto" onClick={onOut}><LogOut size={18} />Cerrar sesión</button></nav>
      <main className="pf-main adm"><h1>{INFO[at][0]}</h1>
        {["restaurantes", "interesados", "pagos", "registro"].includes(at) && !q.data ? <p>{q.isError ? "No se pudo cargar. Revisa tu conexión." : "Cargando…"}</p>
          : at === "restaurantes" ? <><Restaurants list={q.data!.restaurants} /><p className="text-sm text-muted-foreground">{q.data!.ai.on ? `Inteligencia artificial este mes: ${q.data!.ai.uses} de ${q.data!.ai.limit} usos, cerca de US$${q.data!.ai.usd.toFixed(2)}.` : "Inteligencia artificial: apagada. Se activa al poner la clave en el servidor."}</p></> : at === "interesados" ? <Leads list={q.data!.leads} /> : at === "pagos" ? <Pending highlight={ref} /> : at === "registro" ? <Log />
          : at === "precios" ? <PricingPanel /> : at === "promos" ? <PromosPanel /> : <ProviderPanel />}
      </main>
    </div>
  );
}

const FILTERS = [["todos", "Todos"], ["trial", "En prueba"], ["active", "Activos"], ["vencen", "Vencen pronto"], ["suspended", "Suspendidos"], ["demo", "Demos"]] as const;
/** Paid days left, whatever the state. */
const left = (r: RestaurantRow) => daysLeft(r.state === "trial" ? r.trialEnds : r.paidUntil);
function Restaurants({ list }: { list: RestaurantRow[] }) {
  const [q, setQ] = useState(""), [f, setF] = useState<(typeof FILTERS)[number][0]>("todos"), [add, setAdd] = useState(false);
  const real = list.filter((r) => !r.demo);
  const shown = useMemo(() => { const n = q.trim().toLowerCase(); return list.filter((r) => (f === "demo" ? r.demo : !r.demo) && (f === "todos" || f === "demo" || (f === "vencen" ? r.state !== "suspended" && r.state !== "closed" && left(r) <= 7 : r.state === f)) && (!n || `${r.name} ${r.slug} ${r.owner} ${r.ownerName}`.toLowerCase().includes(n))); }, [list, q, f]);
  const cards = [[String(real.length), "restaurantes"], [String(real.filter((r) => r.state === "trial").length), "en prueba"], [String(real.filter((r) => r.state === "active").length), "activos con plan"], [fmt(real.reduce((s, r) => s + r.monthly, 0)), "ingreso mensual"], [String(real.reduce((s, r) => s + r.orders30, 0)), "pedidos en 30 días"]];
  return <>
    <div className="pf-stats">{cards.map(([n, l]) => <div key={l}><b>{n}</b><span>{l}</span></div>)}</div>
    <div className="flex flex-wrap items-center gap-2"><label className="relative min-w-[220px] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" /><input className="adm-field !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o correo" aria-label="Buscar restaurante" /></label><button type="button" className="btn-fire" onClick={() => setAdd(!add)}><Plus size={17} /> Crear restaurante</button></div>
    {add && <Create onDone={() => setAdd(false)} />}
    <div className="flex flex-wrap gap-2">{FILTERS.map(([k, l]) => <button key={k} type="button" className={`qr-seg ${f === k ? "on" : ""}`} aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}</div>
    <ul className="grid gap-2">{shown.map((r) => <li key={r.slug} className="pf-row">
      <div className="min-w-0"><b>{r.name}</b><small>{country(r.country).name} · {r.owner || "sin dueño"}</small></div>
      <div><span className={`pf-state ${r.state}`}>{STATE_LABEL[r.state]}</span><small>{r.plan === "multi" ? "Multi-Sedes" : r.plan === "pro" ? "Pro" : "Esencial"}{!r.demo && r.state !== "closed" ? ` · ${left(r) < 0 ? `venció hace ${-left(r)} d` : `${left(r)} días`}` : ""}</small></div>
      <div><b>{r.orders30}</b><small>pedidos / 30 días</small></div><div><b>{r.items}</b><small>platos</small></div>
      <div className="flex gap-2"><a className="btn-ghost sm" href={`/r/${r.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`Ver la página de ${r.name}`}><ExternalLink size={15} /></a><a className="btn-fire sm" href={`/r/${r.slug}/admin?tab=super`}>Gestionar</a></div>
    </li>)}</ul>
    {!shown.length && <div className="ed-empty"><b>No hay restaurantes aquí</b><p>Cambia el filtro o crea el primero.</p></div>}
  </>;
}
function Create({ onDone }: { onDone: () => void }) {
  const call = useServerFn(platformAdmin), qc = useQueryClient();
  const [d, setD] = useState({ name: "", country: "CO", template: "brasa", whatsapp: "", city: "", sample: true, owner: "", email: "", password: "" });
  const m = useMutation({ mutationFn: () => call({ data: { action: "create", restaurant: { name: d.name, country: d.country, lang: "es", template: d.template, whatsapp: d.whatsapp, city: d.city, sample: d.sample }, owner: { name: d.owner, email: d.email, password: d.password } } }), onSuccess: (r) => { qc.setQueryData(KEY, r); toast.success("Restaurante creado, con 14 días de prueba"); onDone(); if (r.created) window.open(`/r/${r.created}/admin`, "_blank"); }, onError: (e) => toast.error(e.message) });
  const field = (k: "name" | "whatsapp" | "city" | "owner" | "email", label: string, type = "text") => <label className="sa-field"><span>{label}</span><input className="adm-field" type={type} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>;
  return <form className="sa-card" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><h3>Nuevo restaurante (Llave en Mano)</h3><p>Queda listo con su plantilla. Después entras a su panel y montas la carta.</p>
    <div className="sa-grid">{field("name", "Restaurante")}{field("whatsapp", "WhatsApp")}{field("city", "Ciudad")}
      <label className="sa-field"><span>País</span><select className="adm-field" value={d.country} onChange={(e) => setD({ ...d, country: e.target.value })}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
      <label className="sa-field"><span>Plantilla</span><select className="adm-field" value={d.template} onChange={(e) => setD({ ...d, template: e.target.value })}>{TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.niches[0]}</option>)}</select></label>
      {field("owner", "Nombre del dueño")}{field("email", "Correo del dueño", "email")}<label className="sa-field"><span>Contraseña inicial</span><PasswordField value={d.password} onChange={(v) => setD({ ...d, password: v })} placeholder="El dueño la cambia al entrar" /></label></div>
    <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={d.sample} onChange={(e) => setD({ ...d, sample: e.target.checked })} /> Cargar la carta de ejemplo de la plantilla</label>
    <div className="flex gap-2"><button className="btn-fire" disabled={m.isPending}>{m.isPending ? "Creando…" : "Crear"}</button><button type="button" className="btn-ghost" onClick={onDone}>Cancelar</button></div></form>;
}
const KIND: Record<string, string> = { llave: "Llave en Mano", multi: "Multi-Sedes", ar: "3D y Realidad Aumentada", carta: "Envió su carta", duda: "Pregunta" };
const LEAD: Record<LeadRow["status"], string> = { new: "Nuevo", contacted: "Contactado", won: "Ganado", lost: "Perdido" };
function Leads({ list }: { list: LeadRow[] }) {
  const call = useServerFn(platformAdmin), qc = useQueryClient();
  const m = useMutation({ mutationFn: (d: { id: string; status: LeadRow["status"] }) => call({ data: { action: "lead", ...d } }), onSuccess: (r) => qc.setQueryData(KEY, r), onError: (e) => toast.error(e.message) });
  if (!list.length) return <div className="ed-empty"><Inbox size={30} /><b>Aún no hay interesados</b><p>Aquí llegan quienes piden un diseño a medida desde la web.</p></div>;
  return <ul className="grid gap-3">{list.map((l) => { const digits = l.contact.replace(/\D/g, ""); return <li key={l.id} className="sa-card"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3>{l.name}{l.restaurant && ` · ${l.restaurant}`}</h3><p className="ed-help">{KIND[l.kind] ?? l.kind} · {country(l.country).name} · {date(l.createdAt)}</p></div>
    <select className="adm-field !w-40" aria-label={`Estado de ${l.name}`} value={l.status} onChange={(e) => m.mutate({ id: l.id, status: e.target.value as LeadRow["status"] })}>{Object.entries(LEAD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
    {l.message && <p className="whitespace-pre-wrap">{l.message}</p>}
    {l.contact.includes("@") ? <a className="btn-ghost sm w-fit" href={`mailto:${l.contact}`}>{l.contact}</a> : <a className="btn-ghost sm w-fit" href={`https://wa.me/${digits.length <= 10 ? country(l.country).dial : ""}${digits}`} target="_blank" rel="noopener noreferrer">WhatsApp {l.contact}</a>}</li>; })}</ul>;
}
function Pending({ highlight }: { highlight?: string | undefined }) {
  const q = usePlatform(), qc = useQueryClient(), confirm = useServerFn(confirmPayment), [ask, setAsk] = useState<string | null>(null);
  const m = useMutation({ mutationFn: (reference: string) => confirm({ data: { reference } }), onSuccess: () => { toast.success("Pago confirmado. El servicio ya quedó activo."); setAsk(null); void qc.invalidateQueries({ queryKey: KEY }); }, onError: (e) => toast.error(e.message) });
  const list = [...(q.data?.pending ?? [])].sort((a, b) => Number(b.reference === highlight) - Number(a.reference === highlight));
  if (!list.length) return <div className="ed-empty"><Wallet size={30} /><b>No hay pagos por confirmar</b><p>Los pagos por Wompi se confirman solos.</p></div>;
  return <ul className="grid gap-3">{list.map((p) => <li key={p.reference} className={`sa-card ${p.reference === highlight ? "ring-2 ring-[var(--primary)]" : ""}`}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3>{p.restaurant} · {fmt(p.amount)}</h3><p className="ed-help">{p.concept} · {p.method} · {date(p.createdAt)} · {p.reference}</p></div>
    {p.method === "wompi" ? <small>Esperando a Wompi</small> : ask === p.reference ? <div className="flex items-center gap-2"><span className="text-sm">¿Ya viste el dinero en tu cuenta?</span><button type="button" className="btn-fire sm" disabled={m.isPending} onClick={() => m.mutate(p.reference)}>Sí, confirmar</button><button type="button" className="btn-ghost sm" onClick={() => setAsk(null)}>No</button></div> : <button type="button" className="btn-fire sm" onClick={() => setAsk(p.reference)}>Confirmar pago</button>}</div></li>)}</ul>;
}
const ACTION: Record<string, string> = { login: "Entró al panel", "login.fail": "Intento de ingreso fallido", "login.social": "Entró con red social", "password.reset": "Recuperó su contraseña", "password.change": "Cambió su contraseña", "restaurant.create": "Creó un restaurante", "team.add": "Agregó a alguien del equipo", "team.deleteMember": "Quitó a alguien del equipo", "team.setMemberRole": "Cambió un rol", "team.setMemberPassword": "Cambió la contraseña de alguien", "team.setMemberName": "Cambió un nombre" };
function Log() {
  const list = usePlatform().data?.log ?? [];
  return <ul className="grid gap-1">{list.map((l, i) => <li key={i} className="pf-log"><time>{new Date(l.at).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}</time><span><b>{l.who || "Visitante"}</b> {(ACTION[l.action] ?? l.action).replace(/^./, (c) => c.toLowerCase())}{l.restaurant && ` en ${l.restaurant}`}{l.detail && ` · ${l.detail}`}</span></li>)}</ul>;
}
