import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Blocks, Database, FileText, FlaskConical, HandCoins, LayoutGrid, LayoutTemplate, List, MapPin, Paintbrush, QrCode, ReceiptText, Scale, Settings2, ShieldAlert, Store, Trash2, UserCog, Users, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { CLEAR_ALL_PHRASE, demoAdmin } from "@/lib/demo.functions";
import { BrandPanel } from "@/components/admin/BrandPanel";
import { ContentPanel } from "@/components/admin/ContentPanel";
import { LegalPanel } from "@/components/admin/LegalPanel";
import { useTenant } from "@/lib/site-context";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { PlanModePanel } from "@/components/admin/PlanModePanel";
import { ModulesPanel } from "@/components/admin/pos/ModulesPanel";
import { DinerPayPanel } from "@/components/admin/DinerPayPanel";
import { BranchesPanel } from "@/components/admin/BranchesPanel";
import { keep, read } from "@/components/admin/Drop";
import { MenuPanel } from "@/components/admin/menu/MenuPanel";
import { PosSettingsPanel } from "@/components/admin/pos/PosSettingsPanel";
import { usePosSettings } from "@/components/admin/pos/shared";
import { QrPanel } from "@/components/admin/QrPanel";
import { ScopeBar } from "@/components/admin/ScopeBar";
import { TeamPanel } from "@/components/admin/TeamPanel";
import { useBilling } from "@/components/admin/BillingPanels";
import { TeamLink } from "@/components/admin/TeamLink";
import { RoleLimitsPanel } from "@/components/admin/RoleLimitsPanel";
import { EInvoiceSetup } from "@/components/admin/pos/EInvoiceSetup";
import { useBrand } from "@/lib/brand-context";

export const SECTION_IDS = ["marca", "contenido", "legal", "carta", "qr", "equipo", "sedes", "ajustes", "cobros", "plan", "modulos", "cuentas", "factura", "datos", "peligro"] as const;
export type SectionId = (typeof SECTION_IDS)[number];
type Section = { id: SectionId; label: string; icon: LucideIcon; help: string };
/** Everything of one company. New sections go here and in the `content` map below. */
const GROUPS: { title: string; items: Section[] }[] = [
  { title: "Restaurante", items: [
    { id: "marca", label: "Marca", icon: Store, help: "Nombre, logo, colores, contacto y horario." },
    { id: "contenido", label: "Contenido", icon: FileText, help: "Textos, fotos y secciones de su página." },
    { id: "legal", label: "Legal", icon: Scale, help: "Términos, tratamiento de datos y cookies." },
  ] },
  // The same screens the restaurant has in its panel, so nothing has to be done from there.
  { title: "Menú y operación", items: [
    { id: "carta", label: "Carta", icon: UtensilsCrossed, help: "Platos, precios, fotos y agotados." },
    { id: "qr", label: "Código QR", icon: QrCode, help: "Descarga e imprime el de sus mesas." },
    { id: "equipo", label: "Equipo", icon: Users, help: "Quién entra a su panel y qué puede hacer." },
    { id: "sedes", label: "Sedes", icon: MapPin, help: "Sus puntos de venta." },
    { id: "ajustes", label: "Ajustes de caja", icon: Settings2, help: "Impresora, pagos, propinas y domicilios." },
    { id: "cobros", label: "Medios de pago", icon: HandCoins, help: "Dónde le pagan sus clientes." },
  ] },
  { title: "Servicio", items: [
    { id: "plan", label: "Plan y sitio", icon: LayoutTemplate, help: "Plan contratado y qué muestra la web." },
    { id: "modulos", label: "Módulos", icon: Blocks, help: "Lo que este restaurante tiene contratado." },
    { id: "cuentas", label: "Cuentas por rol", icon: UserCog, help: "Cuántas personas pueden entrar al panel." },
    { id: "factura", label: "Facturación electrónica", icon: ReceiptText, help: "Proveedor, resolución e impuestos." },
  ] },
  { title: "Sistema", items: [
    { id: "datos", label: "Datos de prueba", icon: FlaskConical, help: "Pedidos de ejemplo para mostrar el Resumen." },
    { id: "peligro", label: "Borrar pedidos", icon: ShieldAlert, help: "Acciones que no se pueden deshacer." },
  ] },
];
const SECTIONS = GROUPS.flatMap((g) => g.items);

/** Something the plan or a module still has to open. */
const Closed = ({ text, go, onGo }: { text: string; go: string; onGo: () => void }) => <article className="sa-card"><p>{text}</p><button type="button" className="btn-fire sm w-fit" onClick={onGo}>{go}</button></article>;
const Wait = ({ bad }: { bad: boolean }) => <p className={bad ? "text-destructive" : "text-muted-foreground"}>{bad ? "No se pudo leer. Revisa tu conexión y vuelve a abrir esta sección." : "Cargando…"}</p>;
/** Branch being changed, when the restaurant has several. */
function CompanyScope() { const s = usePosSettings().data?.scope; return s?.many ? <ScopeBar scope={s} /> : null; }
function CompanyMenu() {
  const pos = usePosSettings(), bill = useBilling(), [view, setView] = useState<"tarjetas" | "clasico">(() => read("my:view", ["tarjetas", "clasico"], "tarjetas"));
  if (!pos.data) return <Wait bad={pos.isError} />;
  return <><CompanyScope /><div className="co-view" role="group" aria-label="Cómo ver los platos">{([["tarjetas", "En tarjetas", LayoutGrid], ["clasico", "En lista", List]] as const).map(([k, l, I]) => <button key={k} type="button" className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => { setView(k); keep("my:view", k); }}><I size={15} /> {l}</button>)}</div>
    <MenuPanel editor ar={!!pos.data.modules.ar} arMax={bill.data?.pricing.arDishes ?? 10} view={view} editId={null} onEdited={() => undefined} /></>;
}
function CompanyBranches({ onGo }: { onGo: (id: SectionId) => void }) {
  const q = useBilling(); if (!q.data) return <Wait bad={q.isError} />;
  return q.data.sub?.plan === "multi" ? <BranchesPanel more="sube las sedes contratadas en Plan y sitio" /> : <Closed text="Las sedes son del plan Multi-Sedes & Cadenas, y este restaurante tiene otro plan." go="Ver su plan" onGo={() => onGo("plan")} />;
}
function CompanyTill({ onGo }: { onGo: (id: SectionId) => void }) {
  const q = usePosSettings(); if (!q.data) return <Wait bad={q.isError} />;
  return q.data.modules.caja ? <><CompanyScope /><PosSettingsPanel /></> : <Closed text="Estos ajustes necesitan el módulo Caja, que este restaurante no tiene encendido." go="Ver sus módulos" onGo={() => onGo("modulos")} />;
}

function CompanyPay({ onGo }: { onGo: (id: SectionId) => void }) {
  const q = usePosSettings(); if (!q.data) return <Wait bad={q.isError} />;
  return q.data.modules.pagos ? <DinerPayPanel /> : <Closed text="Esta sección necesita el módulo Medios de pago, que este restaurante no tiene encendido." go="Ver sus módulos" onGo={() => onGo("modulos")} />;
}

/** File of one company inside Super Admin. */
export function CompanyPanel({ at, onGo }: { at: SectionId; onGo: (id: SectionId) => void }) {
  const { name, logoSrc } = useBrand(), { slug } = useTenant(), [seen, setSeen] = useState<SectionId[]>([at]);
  useEffect(() => { setSeen((l) => (l.includes(at) ? l : [...l, at])); }, [at]);
  // On a phone the sections are a strip: the open one is always in view.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => { const n = nav.current, b = n?.querySelector<HTMLElement>(".on"); if (n && b && n.scrollWidth > n.clientWidth) n.scrollTo({ left: n.scrollLeft + b.getBoundingClientRect().left - n.getBoundingClientRect().left - 14 }); }, [at]);
  const section = SECTIONS.find((x) => x.id === at)!;
  const qc = useQueryClient();
  const call = useServerFn(demoAdmin);
  const status = useQuery({ queryKey: ["demo-status"], queryFn: () => call({ data: { action: "status" } }) });
  const [ask, setAsk] = useState<"seed" | "clearDemo" | null>(null);
  const [password, setPassword] = useState("");
  const [phrase, setPhrase] = useState("");
  const done = (msg: string) => (r: { demo: number; real: number }) => {
    qc.setQueryData(["demo-status"], r);
    qc.invalidateQueries({ queryKey: ["dashboard-orders"] });
    toast.success(msg);
  };
  const fail = (e: Error) => toast.error(e.message || "No se pudo completar");
  const seed = useMutation({ mutationFn: () => call({ data: { action: "seed", days: 60 } }), onSuccess: done("Datos de prueba cargados en el Resumen"), onError: fail });
  const clearDemo = useMutation({ mutationFn: () => call({ data: { action: "clearDemo" } }), onSuccess: done("Datos de prueba borrados"), onError: fail });
  const clearAll = useMutation({
    mutationFn: () => call({ data: { action: "clearAll", password, phrase: CLEAR_ALL_PHRASE } }),
    onSuccess: (r) => { done("Se borraron todos los pedidos")(r); setPassword(""); setPhrase(""); },
    onError: fail,
  });
  const busy = seed.isPending || clearDemo.isPending || clearAll.isPending;
  const s = status.data;

  const stats = (
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sa-stat"><Database size={20} /><div><b>{s ? s.real : "…"}</b><span>pedidos reales</span></div></div>
        <div className="sa-stat"><FlaskConical size={20} /><div><b>{s ? s.demo : "…"}</b><span>pedidos de prueba</span></div></div>
      </div>
  );
  const content: Record<SectionId, ReactNode> = {
    marca: <BrandPanel />, contenido: <ContentPanel />, legal: <LegalPanel onBrand={() => onGo("marca")} />,
    plan: <PlanModePanel />, modulos: <ModulesPanel />, factura: <EInvoiceSetup />, cuentas: <><TeamLink /><RoleLimitsPanel /></>,
    carta: <CompanyMenu />, qr: <QrPanel />, equipo: <><CompanyScope /><TeamPanel me="superadmin" /></>, sedes: <CompanyBranches onGo={onGo} />, ajustes: <CompanyTill onGo={onGo} />, cobros: <CompanyPay onGo={onGo} />,
    datos: <>
      {stats}
      <article className="sa-card">
        <h3><FlaskConical size={19} /> Datos de prueba del Resumen</h3>
        <p>Crea pedidos de ejemplo de los últimos 60 días para mostrar cómo se ven las estadísticas: ventas por día, horas pico, más vendidos y la matriz de ingeniería de menú. Usan la carta actual, quedan marcados como prueba y no modifican la carta, los precios ni los costos.</p>
        <p className="text-sm text-muted-foreground">Si ya hay datos de prueba, se reemplazan por un set nuevo. Los pedidos reales nunca se tocan.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button className="btn-fire sm" disabled={busy} onClick={() => setAsk("seed")}><FlaskConical size={16} /> {seed.isPending ? "Cargando…" : "Cargar datos de prueba"}</button>
          <button className="btn-ghost sm" disabled={busy || !s?.demo} onClick={() => setAsk("clearDemo")}><Trash2 size={16} /> {clearDemo.isPending ? "Borrando…" : "Restaurar a cero (solo prueba)"}</button>
        </div>
      </article>
    </>,
    peligro: <>
      {stats}
      <article className="sa-card danger">
        <h3><ShieldAlert size={19} /> Borrar todos los pedidos (reales y de prueba)</h3>
        <div className="sa-warn"><AlertTriangle size={20} className="shrink-0" /><p><b>Esta acción no se puede deshacer.</b> Borra de forma permanente todas las ventas registradas del restaurante, incluidas las reales, y el Resumen queda en cero. Úsala solo antes de entregar el sistema o si el cliente lo pide por escrito. Haz antes una copia de seguridad de la base de datos.</p></div>
        <label className="block text-sm">Tu contraseña de SuperAdmin
          <input className="adm-field mt-1" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="block text-sm">Escribe <b>{CLEAR_ALL_PHRASE}</b> para confirmar
          <input className="adm-field mt-1" value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" />
        </label>
        <button className="sa-danger-btn" disabled={busy || !password || phrase !== CLEAR_ALL_PHRASE} onClick={() => clearAll.mutate()}>
          <Trash2 size={16} /> {clearAll.isPending ? "Borrando…" : "Borrar todos los pedidos"}
        </button>
      </article>
    </>,
  };

  return (<>
    <a className="su-link w-fit" href="/superadmin?tab=restaurantes">← Restaurantes</a>
    <div className="co-head">{logoSrc && <img src={logoSrc} alt="" />}<div><h1>{name}</h1><p>/r/{slug}</p></div><div className="co-acts"><a className="btn-fire sm" href={`/panel/${slug}`}>Entrar a su panel</a><a className="btn-ghost sm" href={`/panel/${slug}/editor`}><Paintbrush size={16} /> Diseño</a><a className="btn-ghost sm" href={`/r/${slug}`} target="_blank" rel="noopener noreferrer">Ver su página</a><a className="btn-ghost sm" href={`/superadmin?tab=bitacora&src=cambios&slug=${slug}&days=30`}>Bitácora</a></div></div>
    <div className="co">
    <nav ref={nav} className="co-nav" aria-label={`Secciones de ${name}`}>{GROUPS.map((g) => <div key={g.title}><small>{g.title}</small>{g.items.map((i) => <button key={i.id} type="button" className={`${at === i.id ? "on" : ""} ${i.id === "peligro" ? "risk" : ""}`} aria-current={at === i.id ? "page" : undefined} onClick={() => onGo(i.id)}><i.icon size={17} />{i.label}</button>)}</div>)}</nav>
    <section className="adm-sa rounded-2xl border bg-card">
      <div className="sa-main">
        <header><h2 className="text-2xl text-[var(--amber)]">{section.label}</h2><p className="text-sm text-muted-foreground">{section.help}</p></header>
        {/* Opened sections stay mounted, so unsaved edits survive moving around. */}
        {SECTIONS.filter((x) => x.id === at || seen.includes(x.id)).map((x) => <div key={x.id} className="co-body" hidden={x.id !== at}>{content[x.id]}</div>)}
      </div>

      <ConfirmDialog open={ask === "seed"} title="¿Cargar datos de prueba?" text="Se crearán pedidos de ejemplo de los últimos 60 días. Si ya existen datos de prueba, se reemplazan. Los pedidos reales no se tocan." confirmLabel="Cargar"
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); seed.mutate(); }} />
      <ConfirmDialog open={ask === "clearDemo"} title="¿Borrar los datos de prueba?" text="Se borran solo los pedidos de prueba. Los pedidos reales se conservan." confirmLabel="Borrar"
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); clearDemo.mutate(); }} />
    </section></div></>
  );
}
