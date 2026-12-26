import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Armchair, Bike, ChefHat, CircleUserRound, CookingPot, CreditCard, ExternalLink, LayoutDashboard, LayoutGrid, List, LogOut, Menu as MenuIcon, Moon, Palette, QrCode, Settings2, Store, Sun, Users, UtensilsCrossed, Wallet, type LucideIcon, FileCheck2 } from "lucide-react";
import { z } from "zod";
import { BranchesPanel } from "@/components/admin/BranchesPanel";
import { BrandPanel } from "@/components/admin/BrandPanel";
import { CommissionCard, PaymentsPanel, SubscriptionPanel, useBilling } from "@/components/admin/BillingPanels";
import { ContentPanel } from "@/components/admin/ContentPanel";
import { DashboardPanel } from "@/components/admin/DashboardPanel";
import { LegalPanel } from "@/components/admin/LegalPanel";
import { LockedScreen } from "@/components/admin/LockedScreen";
import { LoginForm } from "@/components/admin/LoginForm";
import { MENU_KEY, MenuPanel, useAdminMenu } from "@/components/admin/menu/MenuPanel";
import { MyPassword } from "@/components/admin/MyPassword";
import { CajaPanel } from "@/components/admin/pos/CajaPanel";
import { CourierPanel } from "@/components/admin/pos/CourierPanel";
import { KitchenPanel } from "@/components/admin/pos/KitchenPanel";
import { MeseroPanel } from "@/components/admin/pos/MeseroPanel";
import { EInvoiceSetup } from "@/components/admin/pos/EInvoiceSetup";
import { PosSettingsPanel } from "@/components/admin/pos/PosSettingsPanel";
import { POS_SETTINGS_KEY, usePosSettings } from "@/components/admin/pos/shared";
import { QrPanel } from "@/components/admin/QrPanel";
import { SuperAdminMenu, SuperAdminPanel, useSaSection } from "@/components/admin/SuperAdminPanel";
import { TeamPanel } from "@/components/admin/TeamPanel";
import { appClient } from "@/lib/app-client";
import { daysLeft } from "@/lib/billing";
import { brandFrom } from "@/lib/brand";
import { useBrand } from "@/lib/brand-context";
import { useLive } from "@/lib/live";
import type { LockInfo } from "@/lib/service";
import { siteQuery, useTenant } from "@/lib/site-context";
import { getMyRole } from "@/lib/team.functions";
import { ScopeBar } from "@/components/admin/ScopeBar";
import { canDeliver, canEditMenu, canSeeAllPeriods, canSeeDashboard, canSeeQr, canSeeTeam, canSetStock, canUseCaja, canUseKitchen, canWait, ROLE_LABEL, type TeamRole } from "@/lib/team-rules";

const TABS = ["dashboard", "caja", "mesas", "cocina", "entregas", "menu", "pagina", "qr", "equipo", "sedes", "ajustes", "cuenta", "factura", "suscripcion", "pagos", "super"] as const;
type Tab = (typeof TABS)[number];
export const Route = createFileRoute("/r/$slug/admin")({
  ssr: false, validateSearch: z.object({ tab: z.enum(TABS).optional().catch(undefined) }),
  head: ({ matches }) => ({ meta: [{ title: `Panel · ${brandFrom(matches).name}` }, { name: "robots", content: "noindex" }] }),
  component: AdminGate,
});

function AdminGate() {
  const brand = useBrand(), { slug } = useTenant();
  const [state, setState] = useState<"loading" | "in" | "out">("loading"), [lock, setLock] = useState<LockInfo | null>(null), [canPay, setCanPay] = useState(false);
  const check = () => appClient.auth.getUser().then(({ data }) => { setLock(data.locked); setCanPay(data.canPay); setState(data.user ? "in" : "out"); }).catch(() => setState((s) => (s === "loading" ? "out" : s)));
  useEffect(() => {
    void check();
    const { data: sub } = appClient.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") void check(); });
    return () => sub.subscription.unsubscribe();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Suspended, reactivated or paid while the panel is open: it changes by itself.
  useLive((e) => { if (e.type === "menu" || e.type === "sync") void check(); }, { staff: true, on: state === "in" && !lock });
  useEffect(() => { if (!lock) return; const t = setInterval(() => void check(), 30_000); return () => clearInterval(t); }, [lock]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state === "loading") return <main className="grid min-h-screen place-items-center text-muted-foreground">Cargando…</main>;
  const out = () => { setLock(null); setState("out"); void appClient.auth.signOut(); };
  if (lock && canPay) return <PayOnly onOut={out} />;
  if (lock) return <LockedScreen lock={lock} onBack={out} />;
  return state === "in" ? <Admin /> : <LoginForm brand={brand} next={`/r/${slug}/admin`} onLocked={setLock} footer={<a className="auth-link" href={`/r/${slug}`}>← Volver a la carta</a>} />;
}
/** Trial over or service paused: the owner can still choose a plan and pay. */
function PayOnly({ onOut }: { onOut: () => void }) {
  const { name, logoSrc } = useBrand(), [pays, setPays] = useState(false);
  return <div className="adm min-h-screen"><header className="border-b"><div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">{logoSrc && <img src={logoSrc} alt="" className="h-11 w-11 object-contain" />}<h1 className="mr-auto text-lg">{name}</h1><button type="button" className="btn-ghost sm" onClick={onOut}><LogOut size={16} /> Salir</button></div></header><main className="mx-auto max-w-6xl px-4 py-6">{pays ? <PaymentsPanel /> : <SubscriptionPanel onRenew={() => setPays(true)} />}{pays && <button type="button" className="btn-ghost sm mt-3" onClick={() => setPays(false)}>Volver al plan</button>}</main></div>;
}

type Theme = "panel" | "dark" | "light";
type Mode = "tarjetas" | "clasico";
const read = <T extends string>(k: string, ok: readonly T[], d: T): T => { try { const v = localStorage.getItem(k) as T; return ok.includes(v) ? v : d; } catch { return d; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const ICON: Record<Tab, LucideIcon> = { dashboard: LayoutDashboard, caja: Wallet, mesas: Armchair, cocina: ChefHat, entregas: Bike, menu: UtensilsCrossed, pagina: Palette, qr: QrCode, equipo: Users, sedes: Store, ajustes: Settings2, cuenta: CircleUserRound, factura: FileCheck2, suscripcion: CreditCard, pagos: Wallet, super: Settings2 };
const PAGE = [["marca", "Marca"], ["pagina", "Página"], ["legal", "Legal"]] as const;

function Admin() {
  const qc = useQueryClient(), nav = useNavigate(), t = useTenant(), { tab: asked } = Route.useSearch();
  const { name, logoSrc } = useBrand();
  const [theme, setTheme] = useState<Theme>(() => read("my:theme", ["panel", "dark", "light"], "panel"));
  const [mode, setMode] = useState<Mode>(() => read("my:view", ["tarjetas", "clasico"], "tarjetas"));
  const [tab, setTabState] = useState<Tab>(asked ?? "dashboard"), [page, setPage] = useState<(typeof PAGE)[number][0]>("marca");
  const [editId, setEditId] = useState<string | null>(null), [navOpen, setNavOpen] = useState(false);
  const setTab = (k: Tab) => { setTabState(k); setNavOpen(false); void nav({ to: "/r/$slug/admin", params: { slug: t.slug }, search: { tab: k }, replace: true, resetScroll: false }); scrollTo({ top: 0, behavior: "instant" }); };
  useEffect(() => { const d = document.documentElement; d.dataset["theme"] = theme; keep("my:theme", theme); return () => { d.dataset["theme"] = "marca"; }; }, [theme]);
  useEffect(() => { keep("my:view", mode); }, [mode]);
  const role = useQuery({ queryKey: ["my-role"], queryFn: async () => { const [{ data: u }, me] = await Promise.all([appClient.auth.getUser(), getMyRole()]); return { role: me.role as TeamRole | null, email: u.user?.email ?? "", name: me.name ?? "" }; } });
  const headRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const h = headRef.current; if (!h) return;
    const set = () => document.documentElement.style.setProperty("--admh", `${h.offsetHeight}px`);
    set(); const ro = new ResizeObserver(set); ro.observe(h); return () => ro.disconnect();
  }, [role.data]);
  const r = role.data?.role, editor = canEditMenu(r), isSa = r === "superadmin";
  // Brand, texts and prices edited from another device.
  useLive((e) => { if (e.type === "menu") { void qc.invalidateQueries({ queryKey: siteQuery.queryKey }); void qc.invalidateQueries({ queryKey: MENU_KEY }); void qc.invalidateQueries({ queryKey: POS_SETTINGS_KEY }); } }, { staff: true, on: !!r });
  const [saAt, setSaAt] = useSaSection(), [saFolded, setSaFolded] = useState(() => read("my:sa-folded", ["0", "1"], "0") === "1");
  const posQ = usePosSettings(!!r), mods = posQ.data?.modules, billing = useBillingIf(editor);
  const screenOn = !!mods?.cocina && !!posQ.data?.pos.kitchenScreen, multi = billing?.sub?.plan === "multi";
  const menuQ = useAdminMenu(canSeeDashboard(r));
  // Each role sees only its tabs; Caja, Mesas, Cocina and Entregas appear only with their modules.
  const tabs = useMemo(() => {
    const list: ([Tab, string] | false | undefined)[] = [
    canSeeDashboard(r) && ["dashboard", "Resumen"], mods?.caja && canUseCaja(r) && ["caja", "Caja"], mods?.caja && mods.mesero && canWait(r) && ["mesas", "Mesas"],
    mods?.caja && screenOn && canUseKitchen(r) && ["cocina", "Cocina"], mods?.domicilios && canDeliver(r) && ["entregas", "Mis entregas"],
    canSetStock(r) && ["menu", editor ? "Carta" : "Disponibilidad"], editor && ["pagina", "Mi página"], canSeeQr(r) && ["qr", "QR"], canSeeTeam(r) && ["equipo", "Equipo"], editor && multi && ["sedes", "Sedes"],
    mods?.caja && editor && ["ajustes", "Ajustes"], mods?.facturacion && editor && ["factura", "Facturación"], ["cuenta", "Mi cuenta"], editor && ["suscripcion", "Suscripción"], editor && ["pagos", "Pagos"],
    ];
    return list.filter((x): x is [Tab, string] => !!x);
  }, [r, mods, screenOn, editor, multi]);
  // Land on the first tab this role can use (riders on their deliveries, kitchen on the board, cashiers on the till).
  const landed = useRef(false), keys = tabs.map(([k]) => k).join(",");
  useEffect(() => {
    if (!r || posQ.isLoading) return;
    const list = keys.split(",") as Tab[], can = (k: Tab) => list.includes(k) || (k === "super" && isSa) || (k === "sedes" && editor && !billing);
    if (!landed.current && asked && can(asked)) { landed.current = true; return; }
    const first: Tab = r === "mesero" ? "mesas" : r === "domiciliario" ? "entregas" : r === "cocina" ? "cocina" : r === "caja" || r === "staff" ? "caja" : "dashboard";
    if (!landed.current || !can(tab)) setTabState(list.includes(first) ? first : list[0]!);
    landed.current = true;
  }, [r, posQ.isLoading, keys]); // eslint-disable-line react-hooks/exhaustive-deps
  const logout = async () => { await qc.cancelQueries(); await appClient.auth.signOut(); qc.clear(); };

  if (role.isError) return <main className="grid min-h-screen place-items-center p-6 text-center"><div className="grid gap-3"><p>No se pudo abrir el panel. Revisa tu conexión.</p><button type="button" className="btn-fire justify-center" onClick={() => void role.refetch()}>Reintentar</button></div></main>;
  if (!role.data) return <main className="grid min-h-screen place-items-center text-muted-foreground">Cargando…</main>;
  if (!r) return <main className="grid min-h-screen place-items-center p-6"><div className="max-w-md space-y-4 rounded-2xl border bg-card p-8 text-center"><h1 className="text-xl">Sin permiso</h1><p className="text-sm text-muted-foreground">La cuenta {role.data.email} no trabaja en {name}. Pide acceso al dueño del restaurante.</p><button type="button" className="btn-ghost" onClick={() => void logout()}>Cerrar sesión</button></div></main>;
  const trial = billing?.service.state === "trial" ? daysLeft(billing.service.trialEnds) : null;
  return (
    <div className={`adm min-h-screen ${mode === "clasico" ? "adm-clasico" : ""} ${isSa ? `has-sa ${saFolded ? "sa-folded" : ""}` : ""}`}>
      <header ref={headRef} className="sticky top-0 z-30 border-b bg-[var(--glass)] backdrop-blur-md">
        <div className="adm-head mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <a href={`/r/${t.slug}`} title="Ver mi página" className="adm-logo">{logoSrc ? <img src={logoSrc} alt={name} /> : <span>{name.slice(0, 1)}</span>}</a>
          <div className="mr-auto min-w-0"><h1 className="truncate text-lg">{name}</h1><p className="truncate text-xs text-muted-foreground">{role.data.name || role.data.email} · {ROLE_LABEL[r]}</p></div>
          <div className="theme-seg max-sm:hidden" role="group" aria-label="Vista">
            <button type="button" className={mode === "tarjetas" ? "on" : ""} onClick={() => setMode("tarjetas")} title="Vista de tarjetas" aria-label="Vista de tarjetas"><LayoutGrid size={15} /></button>
            <button type="button" className={mode === "clasico" ? "on" : ""} onClick={() => setMode("clasico")} title="Vista de lista" aria-label="Vista de lista"><List size={15} /></button>
          </div>
          <div className="theme-seg" role="group" aria-label="Tema">
            {([["panel", CookingPot, "Tema MenuyApp"], ["dark", Moon, "Tema oscuro"], ["light", Sun, "Tema claro"]] as const).map(([k, I, l]) => <button key={k} type="button" className={theme === k ? "on" : ""} onClick={() => setTheme(k)} title={l} aria-label={l}><I size={15} /></button>)}
          </div>
          <a href={`/r/${t.slug}/carta`} target="_blank" rel="noopener noreferrer" className="icon-btn ghost" title="Abrir la carta" aria-label="Abrir la carta"><ExternalLink size={17} /></a>
          <div className="relative sm:hidden">
            <button type="button" className="icon-btn ghost" onClick={() => setNavOpen(!navOpen)} aria-label="Secciones del panel" aria-expanded={navOpen}><MenuIcon size={18} /></button>
            {navOpen && <div className="adm-nav">{tabs.map(([k, label]) => { const I = ICON[k]; return <button key={k} type="button" className={tab === k ? "on" : ""} onClick={() => setTab(k)}><I size={17} />{label}</button>; })}</div>}
          </div>
          <button type="button" className="icon-btn ghost" onClick={() => void logout()} title="Cerrar sesión" aria-label="Cerrar sesión"><LogOut size={17} /></button>
        </div>
        {trial != null && editor && tab !== "suscripcion" && <button type="button" className="adm-trial" onClick={() => setTab("suscripcion")}>{trial > 0 ? `Te quedan ${trial} ${trial === 1 ? "día" : "días"} de prueba.` : "Hoy termina tu prueba."} <b>Elegir mi plan →</b></button>}
      </header>
      {isSa && <SuperAdminMenu at={tab === "super" ? saAt : null} folded={saFolded} onFold={(v) => { setSaFolded(v); keep("my:sa-folded", v ? "1" : "0"); }} onGo={(id) => { setSaAt(id); setTab("super"); }} />}
      <main className="adm-main mx-auto max-w-6xl px-4 py-6">
        {tab !== "super" && <h2 className="mb-2 text-xl sm:hidden">{tabs.find(([k]) => k === tab)?.[1]}</h2>}
        {posQ.data?.scope?.many && r !== "domiciliario" && <ScopeBar scope={posQ.data.scope} />}
        <div className="adm-tabs hidden flex-wrap gap-1 sm:flex">
          {tabs.map(([k, label]) => { const I = ICON[k]; return <button key={k} type="button" onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined} className={`inline-flex items-center gap-2 rounded-t-xl font-semibold ${tab === k ? "bg-primary text-primary-foreground" : ""}`}><I size={16} /> {label}</button>; })}
        </div>
        {tab === "dashboard" && canSeeDashboard(r) && <>{editor && <FirstSteps items={menuQ.data?.items.length ?? null} photos={menuQ.data?.items.filter((i) => i.img).length ?? 0} go={setTab} />}<DashboardPanel items={menuQ.data?.items ?? []} categories={menuQ.data?.categories ?? []} todayOnly={!canSeeAllPeriods(r)} onEditItem={editor ? (id) => { setEditId(id.split("@")[0]!); setTab("menu"); } : undefined} /></>}
        {tab === "caja" && mods?.caja && canUseCaja(r) && <CajaPanel role={r} />}
        {tab === "mesas" && mods?.caja && mods.mesero && canWait(r) && <MeseroPanel role={r} me="" view={mode} />}
        {tab === "cocina" && screenOn && canUseKitchen(r) && <KitchenPanel />}
        {tab === "entregas" && mods?.domicilios && canDeliver(r) && <CourierPanel />}
        {tab === "menu" && canSetStock(r) && <MenuPanel editor={editor} ar={!!mods?.ar} arMax={billing?.pricing.arDishes ?? 10} view={mode} editId={editId} onEdited={() => setEditId(null)} />}
        {tab === "pagina" && editor && <section className="adm-sa adm-box"><div className="flex flex-wrap gap-2">{PAGE.map(([k, label]) => <button key={k} type="button" className={`qr-seg ${page === k ? "on" : ""}`} aria-pressed={page === k} onClick={() => setPage(k)}>{label}</button>)}</div>
          <div className="grid min-w-0 gap-5" hidden={page !== "marca"}><BrandPanel /></div><div className="grid min-w-0 gap-5" hidden={page !== "pagina"}><ContentPanel /></div><div className="grid min-w-0 gap-5" hidden={page !== "legal"}><LegalPanel onBrand={() => setPage("marca")} /></div></section>}
        {tab === "qr" && canSeeQr(r) && <QrPanel />}
        {tab === "equipo" && canSeeTeam(r) && <TeamPanel me={r} />}
        {tab === "sedes" && editor && <BranchesPanel />}
        {tab === "ajustes" && editor && mods?.caja && <PosSettingsPanel />}
        {tab === "factura" && editor && mods?.facturacion && <section className="adm-sa adm-box"><EInvoiceSetup /></section>}
        {tab === "cuenta" && <MyPassword email={role.data.email} name={role.data.name} />}
        {tab === "suscripcion" && editor && <SubscriptionPanel onRenew={() => setTab("pagos")} />}
        {tab === "pagos" && editor && <><PaymentsPanel /><CommissionCard /></>}
        {tab === "super" && isSa && <SuperAdminPanel at={saAt} />}
      </main>
      <footer className="px-4 pb-8 pt-4 text-center text-sm text-muted-foreground"><p>{name} usa <a className="foot-link" href="/" target="_blank" rel="noopener noreferrer">MenuyApp</a></p></footer>
    </div>
  );
}
function useBillingIf(on: boolean) { return useBilling(on).data ?? null; }

/** New restaurants: what is left to be ready to sell. It goes away when everything is done. */
function FirstSteps({ items, photos, go }: { items: number | null; photos: number; go: (t: Tab) => void }) {
  const b = useBrand(), { slug } = useTenant();
  const [hidden, setHidden] = useState(() => read(`my:${slug}:steps`, ["0", "1"], "0") === "1"), [qr, setQr] = useState(() => read(`my:${slug}:qr-seen`, ["0", "1"], "0") === "1");
  if (hidden || items == null) return null;
  const steps: { ok: boolean; text: string; tab: Tab }[] = [
    { ok: items > 0, text: "Agrega tus platos", tab: "menu" }, { ok: photos >= 3, text: "Ponle foto a tus platos más vendidos", tab: "menu" },
    { ok: !!b.whatsapp && !!b.address, text: "Confirma tu WhatsApp y tu dirección", tab: "pagina" }, { ok: !!b.logo, text: "Sube tu logo", tab: "pagina" }, { ok: qr, text: "Descarga tu QR y ponlo en las mesas", tab: "qr" },
  ];
  const done = steps.filter((s) => s.ok).length;
  if (done === steps.length) return null;
  return (
    <section className="adm-steps"><div><h3>Deja tu menú listo para vender</h3><p>{done} de {steps.length} pasos</p><span className="adm-bar"><i style={{ width: `${(done / steps.length) * 100}%` }} /></span></div>
      <ul>{steps.map((s) => <li key={s.text} className={s.ok ? "ok" : ""}><button type="button" onClick={() => { if (s.tab === "qr") { keep(`my:${slug}:qr-seen`, "1"); setQr(true); } go(s.tab); }}>{s.text}</button></li>)}</ul>
      <button type="button" className="auth-link" onClick={() => { keep(`my:${slug}:steps`, "1"); setHidden(true); }}>Ocultar</button></section>
  );
}
