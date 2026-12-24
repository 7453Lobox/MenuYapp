import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, BadgeDollarSign, Blocks, Database, FileText, FlaskConical, LayoutTemplate, ReceiptText, Scale, ShieldAlert, ShieldCheck, Store, Trash2, Users, WalletCards, X, type LucideIcon } from "lucide-react";
import { CLEAR_ALL_PHRASE, demoAdmin } from "@/lib/demo.functions";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { PlanModePanel } from "@/components/admin/PlanModePanel";
import { ModulesPanel } from "@/components/admin/pos/ModulesPanel";
import { RoleLimitsPanel } from "@/components/admin/RoleLimitsPanel";
import { EInvoiceSetup } from "@/components/admin/pos/EInvoiceSetup";
import { PricingPanel } from "@/components/admin/PricingPanel";
import { PromosPanel } from "@/components/admin/PromosPanel";
import { BrandPanel } from "@/components/admin/BrandPanel";
import { ContentPanel } from "@/components/admin/ContentPanel";
import { LegalPanel } from "@/components/admin/LegalPanel";
import { ProviderPanel } from "@/components/admin/ProviderPanel";
import { useBrand } from "@/lib/brand-context";

export type SectionId = "marca" | "contenido" | "legal" | "plan" | "precios" | "cobros" | "modulos" | "factura" | "cuentas" | "datos" | "peligro";
type Section = { id: SectionId; label: string; icon: LucideIcon; help: string };
/** Side menu. New sections go here and in the `content` map below. */
const GROUPS: { title: string; items: Section[] }[] = [
  { title: "Restaurante", items: [
    { id: "marca", label: "Marca", icon: Store, help: "Nombre, logo, colores, datos legales, contacto y horario." },
    { id: "contenido", label: "Contenido", icon: FileText, help: "Textos y fotos de la landing, Google, dominio y prefijo de los pedidos." },
    { id: "legal", label: "Legal", icon: Scale, help: "Páginas legales, condiciones de domicilio y aviso de cookies." },
    { id: "plan", label: "Plan y sitio", icon: LayoutTemplate, help: "Plan contratado y qué muestra la web." },
    { id: "modulos", label: "Módulos", icon: Blocks, help: "Lo que este restaurante tiene contratado." },
    { id: "cuentas", label: "Cuentas por rol", icon: Users, help: "Cuántas personas pueden entrar al panel." },
    { id: "factura", label: "Facturación electrónica", icon: ReceiptText, help: "Proveedor, resolución e impuestos." },
  ] },
  { title: "Comercial", items: [
    { id: "precios", label: "Planes y precios", icon: BadgeDollarSign, help: "Lo que se ofrece y lo que se cobra." },
    { id: "cobros", label: "Cobros y contacto", icon: WalletCards, help: "Tus cuentas para recibir pagos y tu WhatsApp." },
  ] },
  { title: "Sistema", items: [
    { id: "datos", label: "Datos de prueba", icon: FlaskConical, help: "Pedidos de ejemplo para mostrar el Dashboard." },
    { id: "peligro", label: "Borrar pedidos", icon: ShieldAlert, help: "Acciones que no se pueden deshacer." },
  ] },
];
const SECTIONS = GROUPS.flatMap((g) => g.items);
const KEY = "hw-sa-section";

/** Section open in Super Admin, remembered in this browser tab. */
export function useSaSection() {
  const [at, setAt] = useState<SectionId>(() => { try { const v = sessionStorage.getItem(KEY); return SECTIONS.find((x) => x.id === v)?.id ?? "marca"; } catch { return "marca"; } });
  return [at, (id: SectionId) => { setAt(id); try { sessionStorage.setItem(KEY, id); } catch { /* ignore */ } }] as const;
}

/** SuperAdmin only: side menu outside the panel window, available from every tab. It is a drawer on narrow screens. */
export function SuperAdminMenu({ at, folded, onFold, onGo }: { at: SectionId | null; folded: boolean; onFold: (v: boolean) => void; onGo: (id: SectionId) => void }) {
  const { name, logoSrc } = useBrand();
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [menu]);
  return (
    <>
      <button type="button" className="sa-open" onClick={() => { onFold(false); setMenu(true); }} aria-label="Abrir el menú de Super Admin" aria-expanded={menu} aria-controls="sa-side"><ShieldCheck size={18} /><span>Super Admin</span></button>
      {menu && <div className="sa-veil" onClick={() => setMenu(false)} aria-hidden />}
      <nav id="sa-side" className={`sa-side ${menu ? "open" : ""} ${folded ? "folded" : ""}`} aria-label="Super Admin">
        <div className="sa-side-head">
          <img src={logoSrc} alt="" /><div><b>{name}</b><span>Super Admin</span></div>
          <button type="button" className="sa-close" onClick={() => setMenu(false)} aria-label="Cerrar menú"><X size={18} /></button>
        </div>
        <div className="sa-side-list">
          {GROUPS.map((g) => (
            <div key={g.title} className="sa-group"><p>{g.title}</p>
              {g.items.map((i) => <button key={i.id} type="button" className={`${at === i.id ? "on" : ""} ${i.id === "peligro" ? "risk" : ""}`} aria-current={at === i.id ? "page" : undefined} onClick={() => { setMenu(false); onGo(i.id); }}><i.icon size={17} />{i.label}</button>)}
            </div>
          ))}
        </div>
        <button type="button" className="sa-fold" onClick={() => onFold(!folded)} aria-expanded={!folded} title={folded ? "Mostrar el menú de Super Admin" : "Ocultar el menú"} aria-label={folded ? "Mostrar el menú de Super Admin" : "Ocultar el menú de Super Admin"}><ShieldCheck size={18} /><span>Super Admin</span></button>
      </nav>
    </>
  );
}

/** SuperAdmin only: the section chosen in the side menu. */
export function SuperAdminPanel({ at, onGo }: { at: SectionId; onGo: (id: SectionId) => void }) {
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
  const seed = useMutation({ mutationFn: () => call({ data: { action: "seed", days: 60 } }), onSuccess: done("Datos de prueba cargados en el Dashboard"), onError: fail });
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
    marca: <BrandPanel />, contenido: <ContentPanel />, legal: <LegalPanel onBrand={() => onGo("marca")} />, plan: <PlanModePanel />, precios: <><PromosPanel /><PricingPanel /></>, cobros: <ProviderPanel />, modulos: <ModulesPanel />, factura: <EInvoiceSetup />, cuentas: <RoleLimitsPanel />,
    datos: <>
      {stats}
      <article className="sa-card">
        <h3><FlaskConical size={19} /> Datos de prueba del Dashboard</h3>
        <p>Crea pedidos de ejemplo de los últimos 60 días para mostrar cómo se ven las estadísticas: ventas por día, horas pico, más vendidos, Ejecutivos y la matriz de ingeniería de menú. Usan la carta actual, quedan marcados como prueba y no modifican la carta, los precios ni los costos.</p>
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
        <div className="sa-warn"><AlertTriangle size={20} className="shrink-0" /><p><b>Esta acción no se puede deshacer.</b> Borra de forma permanente todas las ventas registradas del restaurante, incluidas las reales, y el Dashboard queda en cero. Úsala solo antes de entregar el sistema o si el cliente lo pide por escrito. Haz antes una copia de seguridad de la base de datos.</p></div>
        <label className="block text-sm">Tu contraseña de SuperAdmin
          <input className="adm-field mt-1" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="block text-sm">Escribe <b>{CLEAR_ALL_PHRASE}</b> para confirmar
          <input className="adm-field mt-1" value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" />
        </label>
        <p className="text-xs text-muted-foreground">Verificación en dos pasos (2FA): pendiente de activar. Cuando se configure, esta acción pedirá además el código de tu aplicación de autenticación.</p>
        <button className="sa-danger-btn" disabled={busy || !password || phrase !== CLEAR_ALL_PHRASE} onClick={() => clearAll.mutate()}>
          <Trash2 size={16} /> {clearAll.isPending ? "Borrando…" : "Borrar todos los pedidos"}
        </button>
      </article>
    </>,
  };

  return (
    <section className="adm-sa rounded-2xl border bg-card">
      <div className="sa-main">
        <header><h2 className="text-2xl text-[var(--amber)]">{section.label}</h2><p className="text-sm text-muted-foreground">{section.help}</p></header>
        {/* Every section stays mounted, so unsaved edits survive moving around the menu. */}
        {SECTIONS.map((x) => <div key={x.id} className="grid min-w-0 gap-5" hidden={x.id !== at}>{content[x.id]}</div>)}
      </div>

      <ConfirmDialog open={ask === "seed"} title="¿Cargar datos de prueba?" text="Se crearán pedidos de ejemplo de los últimos 60 días. Si ya existen datos de prueba, se reemplazan. Los pedidos reales no se tocan." confirmLabel="Cargar"
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); seed.mutate(); }} />
      <ConfirmDialog open={ask === "clearDemo"} title="¿Borrar los datos de prueba?" text="Se borran solo los pedidos de prueba. Los pedidos reales se conservan." confirmLabel="Borrar"
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); clearDemo.mutate(); }} />
    </section>
  );
}
