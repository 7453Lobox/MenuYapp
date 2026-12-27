import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { ArrowRight, ChevronDown, Copy, ExternalLink, LayoutGrid, List, LogOut, Menu as MenuIcon, PanelsTopLeft, Plus, QrCode, ShieldCheck, X } from "lucide-react";
import { Logo } from "@/components/app/Pages";
import { AccountPanel, useAccount } from "@/components/admin/AccountPanel";
import { DinerPayPanel } from "@/components/admin/DinerPayPanel";
import { BranchesPanel } from "@/components/admin/BranchesPanel";
import { CommissionCard, PaymentsPanel, SubscriptionPanel, useBilling } from "@/components/admin/BillingPanels";
import { DashboardPanel } from "@/components/admin/DashboardPanel";
import { DesignHome } from "@/components/admin/editor/DesignHome";
import { LockedScreen } from "@/components/admin/LockedScreen";
import { LoginForm } from "@/components/admin/LoginForm";
import { MENU_KEY, MenuPanel, useAdminMenu } from "@/components/admin/menu/MenuPanel";
import { CajaPanel } from "@/components/admin/pos/CajaPanel";
import { CourierPanel } from "@/components/admin/pos/CourierPanel";
import { KitchenPanel } from "@/components/admin/pos/KitchenPanel";
import { MeseroPanel } from "@/components/admin/pos/MeseroPanel";
import { PosSettingsPanel } from "@/components/admin/pos/PosSettingsPanel";
import { POS_SETTINGS_KEY, usePosSettings } from "@/components/admin/pos/shared";
import { NewOrders } from "@/components/admin/NewOrders";
import { QrPanel } from "@/components/admin/QrPanel";
import { TeamPanel } from "@/components/admin/TeamPanel";
import { MINE, NAV, TAB_INFO, type Tab } from "@/components/admin/tabs";
import { appClient } from "@/lib/app-client";
import { daysLeft } from "@/lib/billing";
import { useBrand } from "@/lib/brand-context";
import { useLive } from "@/lib/live";
import { siteAddress } from "@/lib/seo";
import { panelCss, resolveLook } from "@/templates/design";
import type { LockInfo } from "@/lib/service";
import { siteQuery, useTenant } from "@/lib/site-context";
import { getMyRole } from "@/lib/team.functions";
import { ScopeBar } from "@/components/admin/ScopeBar";
import { canDeliver, canEditMenu, canSeeAllPeriods, canSeeDashboard, canSeeQr, canSeeTeam, canSetStock, canUseCaja, canUseKitchen, canWait, ROLE_LABEL, type TeamRole } from "@/lib/team-rules";

/** Signed in, with the service in force. Everything under /panel/<restaurant> goes through here. */
export function PanelGate({ children }: { children: ReactNode }) {
  const { slug } = useTenant();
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
  return state === "in" ? children : <LoginForm next={`/panel/${slug}`} onLocked={setLock} footer={<a className="auth-link" href={`/r/${slug}`}>← Volver a la carta</a>} />;
}
/** Trial over or service paused: the owner can still choose a plan and pay. */
function PayOnly({ onOut }: { onOut: () => void }) {
  const { name, logoSrc } = useBrand(), [pays, setPays] = useState(false);
  return <div className="adm min-h-screen"><header className="border-b"><div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">{logoSrc && <img src={logoSrc} alt="" className="h-11 w-11 object-contain" />}<h1 className="mr-auto text-lg">{name}</h1><button type="button" className="btn-ghost sm" onClick={onOut}><LogOut size={16} /> Salir</button></div></header><main className="mx-auto max-w-6xl px-4 py-6">{pays ? <PaymentsPanel /> : <SubscriptionPanel onRenew={() => setPays(true)} />}{pays && <button type="button" className="btn-ghost sm mt-3" onClick={() => setPays(false)}>Volver al plan</button>}</main></div>;
}

type Theme = "marca" | "dark" | "light";
type Mode = "tarjetas" | "clasico";
const read = <T extends string>(k: string, ok: readonly T[], d: T): T => { try { const v = localStorage.getItem(k) as T; return ok.includes(v) ? v : d; } catch { return d; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

/** A menu that opens under its button and closes with Escape, a click outside or a choice. */
function Drop({ label, className = "", right = false, on = false, children }: { label: ReactNode; className?: string; right?: boolean; on?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); };
  }, [open]);
  return <div className="pn-drop" ref={box}><button ref={btn} type="button" className={`${className} ${on ? "on" : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>{open && <div className={`pn-pop ${right ? "right" : ""}`}>{children(() => setOpen(false))}</div>}</div>;
}
export function Avatar({ name, photo, size = 38 }: { name: string; photo?: string | undefined; size?: number }) {
  return photo ? <img className="pn-face" src={photo} alt="" width={size} height={size} /> : <span className="pn-face" style={{ width: size, height: size }}>{(name.trim()[0] ?? "M").toUpperCase()}</span>;
}

export function Panel({ asked }: { asked: Tab | undefined }) {
  const qc = useQueryClient(), nav = useNavigate(), t = useTenant(), { name, logoSrc } = useBrand();
  const brand = useBrand(), site = useQuery(siteQuery).data;
  // Clear until the restaurant has its own brand (a design or its colours); then its brand. What the person picks always wins.
  const [chosen, setChosen] = useState<Theme | "">(() => read<Theme | "">(`my:${t.slug}:look`, ["marca", "dark", "light"], "")), own = !!site?.design || !!brand.primary, theme: Theme = chosen || (own ? "marca" : "light");
  const setTheme = (v: Theme) => { setChosen(v); keep(`my:${t.slug}:look`, v); };
  const css = useMemo(() => panelCss(resolveLook(t.template, site?.design ?? null, brand)), [t.template, site?.design, brand]);
  const [mode, setMode] = useState<Mode>(() => read("my:view", ["tarjetas", "clasico"], "tarjetas"));
  // «clasica» = menu at the top; «pestanas» = the tabs of always.
  const [look, setLook] = useState(() => read("my:nav", ["clasica", "pestanas"], "clasica")), old = look === "pestanas";
  const [tab, setTabState] = useState<Tab>(asked ?? "dashboard");
  const [editId, setEditId] = useState<string | null>(null), [navOpen, setNavOpen] = useState(false);
  const setTab = (k: Tab) => { setTabState(k); setNavOpen(false); void nav({ to: "/panel/$slug", params: { slug: t.slug }, search: { tab: k }, resetScroll: false }); scrollTo({ top: 0, behavior: "instant" }); };
  // Back and forward buttons of the browser.
  useEffect(() => { if (asked) setTabState(asked); }, [asked]);
  useEffect(() => { const d = document.documentElement; d.dataset["theme"] = theme; return () => { d.dataset["theme"] = "panel"; }; }, [theme]);
  useEffect(() => { keep("my:view", mode); }, [mode]);
  useEffect(() => { if (!navOpen) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setNavOpen(false); }; document.body.style.overflow = "hidden"; addEventListener("keydown", k); return () => { document.body.style.overflow = ""; removeEventListener("keydown", k); }; }, [navOpen]);
  const role = useQuery({ queryKey: ["my-role"], queryFn: async () => { const [{ data: u }, me] = await Promise.all([appClient.auth.getUser(), getMyRole()]); return { role: me.role as TeamRole | null, email: u.user?.email ?? "", name: me.name ?? "" }; } });
  const account = useAccount().data;
  const headRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const h = headRef.current; if (!h) return;
    const set = () => document.documentElement.style.setProperty("--admh", `${h.offsetHeight}px`);
    set(); const ro = new ResizeObserver(set); ro.observe(h); return () => ro.disconnect();
  }, [role.data]);
  const r = role.data?.role, editor = canEditMenu(r), isSa = r === "superadmin";
  // Brand, texts and prices edited from another device.
  useLive((e) => { if (e.type === "billing" || e.type === "sync") void qc.invalidateQueries({ queryKey: ["billing"] }); if (e.type === "menu") { void qc.invalidateQueries({ queryKey: siteQuery.queryKey }); void qc.invalidateQueries({ queryKey: MENU_KEY }); void qc.invalidateQueries({ queryKey: POS_SETTINGS_KEY }); } }, { staff: true, on: !!r });
  const posQ = usePosSettings(!!r), mods = posQ.data?.modules, billing = useBilling(editor).data ?? null;
  const screenOn = !!mods?.cocina && !!posQ.data?.pos.kitchenScreen, multi = billing?.sub?.plan === "multi";
  const menuQ = useAdminMenu(canSeeDashboard(r));
  // Each role sees only its sections; Caja, Mesas, Cocina and Entregas appear only with their modules.
  const tabs = useMemo(() => {
    const can: Partial<Record<Tab, unknown>> = {
      dashboard: canSeeDashboard(r), caja: mods?.caja && canUseCaja(r), mesas: mods?.caja && mods.mesero && canWait(r), cocina: mods?.caja && screenOn && canUseKitchen(r), entregas: mods?.domicilios && canDeliver(r),
      menu: canSetStock(r), diseno: editor, qr: canSeeQr(r), ajustes: mods?.caja && editor, cobros: mods?.pagos && editor, equipo: canSeeTeam(r), sedes: editor && multi, cuenta: true, suscripcion: editor, pagos: editor,
    };
    return (Object.keys(TAB_INFO) as Tab[]).filter((k) => !!can[k]);
  }, [r, mods, screenOn, editor, multi]);
  // Land on the first section this role can use (riders on their deliveries, kitchen on the board, cashiers on the till).
  const landed = useRef(false), keys = tabs.join(",");
  useEffect(() => {
    if (!r || posQ.isLoading) return;
    const can = (k: Tab) => tabs.includes(k) || (k === "sedes" && editor && !billing);
    if (!landed.current && asked && can(asked)) { landed.current = true; return; }
    const first: Tab = r === "mesero" ? "mesas" : r === "domiciliario" ? "entregas" : r === "cocina" ? "cocina" : r === "caja" || r === "staff" ? "caja" : "dashboard";
    if (!landed.current || !can(tab)) setTabState(tabs.includes(first) ? first : tabs[0]!);
    landed.current = true;
  }, [r, posQ.isLoading, keys]); // eslint-disable-line react-hooks/exhaustive-deps
  const logout = async () => { await qc.cancelQueries(); await appClient.auth.signOut(); qc.clear(); };

  if (role.isError) return <main className="grid min-h-screen place-items-center p-6 text-center"><div className="grid gap-3"><p>No se pudo abrir el panel. Revisa tu conexión.</p><button type="button" className="btn-fire justify-center" onClick={() => void role.refetch()}>Reintentar</button></div></main>;
  if (!role.data) return <main className="grid min-h-screen place-items-center text-muted-foreground">Cargando…</main>;
  if (!r) return <main className="grid min-h-screen place-items-center p-6"><div className="max-w-md space-y-4 rounded-2xl border bg-card p-8 text-center"><h1 className="text-xl">Sin permiso</h1><p className="text-sm text-muted-foreground">La cuenta {role.data.email} no trabaja en {name}. Pide acceso al dueño del restaurante.</p><a className="btn-fire justify-center" href="/ingresar">Ir a mis restaurantes</a><button type="button" className="btn-ghost" onClick={() => void logout()}>Cerrar sesión</button></div></main>;
  const trial = billing?.service.state === "trial" ? daysLeft(billing.service.trialEnds) : null;
  const label = (k: Tab) => (k === "menu" && !editor ? "Disponibilidad" : TAB_INFO[k].name), who = role.data.name || role.data.email;
  const groups = NAV.map((g) => ({ ...g, tabs: g.tabs.filter((k) => tabs.includes(k)) })).filter((g) => g.tabs.length), mine = MINE.filter((k) => tabs.includes(k));
  const group = groups.find((g) => g.tabs.includes(tab)), side = group ? group.tabs : mine.includes(tab) ? mine : [];
  const others = (account?.places ?? []).filter((p) => p.slug !== t.slug);
  const item = (k: Tab, close?: () => void) => { const I = TAB_INFO[k].icon; return <button key={k} type="button" className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => { close?.(); setTab(k); }}><I size={19} /><span><b>{label(k)}</b><small>{TAB_INFO[k].help}</small></span></button>; };
  const places = <>{others.map((p) => <a key={p.slug} href={`/panel/${p.slug}`}>{p.logo ? <img src={p.logo} alt="" /> : <Avatar name={p.name} size={30} />}<span><b>{p.name}</b><small>{ROLE_LABEL[p.role]}</small></span></a>)}<a href="/crear"><Plus size={19} /><span><b>Crear otro restaurante</b></span></a></>;
  const themes = <div className="pn-themes" role="group" aria-label="Tema">{([["marca", "Marca", own ? `Los colores de ${name}` : "Los colores de tu plantilla. Cambian cuando elijas tu diseño"], ["dark", "Oscuro", "Tema oscuro"], ["light", "Claro", "Tema claro"]] as const).map(([k, l, help]) => <button key={k} type="button" className={theme === k ? "on" : ""} aria-pressed={theme === k} onClick={() => setTheme(k)} title={help}><i className={k} />{l}</button>)}</div>;
  const looks = <div className="pn-looks">
    <div><span>Tema</span>{themes}</div>
    <div><span>Listas</span><div className="theme-seg" role="group" aria-label="Listas"><button type="button" className={mode === "tarjetas" ? "on" : ""} aria-pressed={mode === "tarjetas"} onClick={() => setMode("tarjetas")} title="En tarjetas" aria-label="En tarjetas"><LayoutGrid size={15} /></button><button type="button" className={mode === "clasico" ? "on" : ""} aria-pressed={mode === "clasico"} onClick={() => setMode("clasico")} title="En lista" aria-label="En lista"><List size={15} /></button></div></div>
  </div>;
  const swap = <button type="button" onClick={() => { const v = old ? "clasica" : "pestanas"; setLook(v); keep("my:nav", v); }}><PanelsTopLeft size={19} /><span><b>{old ? "Usar el menú de arriba" : "Volver a la vista de pestañas"}</b><small>Es el mismo panel, ordenado de otra forma.</small></span></button>;
  const admin = isSa && <a href={`/superadmin/${t.slug}`}><ShieldCheck size={19} /><span><b>Súper Admin</b><small>Plan, módulos y datos de esta empresa</small></span></a>;
  const exit = <button type="button" onClick={() => void logout()}><LogOut size={19} /><span><b>Cerrar sesión</b></span></button>;
  return (
    <div className={`adm pn min-h-screen ${mode === "clasico" ? "adm-clasico" : ""} ${old ? "pn-old" : ""}`}>
      <style>{css}</style>
      <header ref={headRef} className="pn-top">
        <div className="pn-bar">
          <button type="button" className="icon-btn ghost pn-burger" onClick={() => setNavOpen(true)} aria-label="Menú del panel" aria-expanded={navOpen}><MenuIcon size={21} /></button>
          <button type="button" className="pn-logo" onClick={() => setTab(tabs[0]!)} aria-label="MenuYApp, inicio del panel"><Logo size={32} /></button>
          <Drop className="pn-place" label={<>{logoSrc ? <img src={logoSrc} alt="" /> : <Avatar name={name} size={30} />}<b>{name}</b><ChevronDown size={16} /></>}>{() => <><p>Mis restaurantes</p>{places}</>}</Drop>
          {!old && <nav className="pn-nav" aria-label="Panel">{groups.map((g) => g.tabs.length === 1 ? <button key={g.id} type="button" className={tab === g.tabs[0] ? "on" : ""} aria-current={tab === g.tabs[0] ? "page" : undefined} onClick={() => setTab(g.tabs[0]!)}>{g.tabs[0] === "menu" ? label("menu") : g.name}</button> : <Drop key={g.id} on={g.tabs.includes(tab)} label={<>{g.name}<ChevronDown size={15} /></>}>{(close) => g.tabs.map((k) => item(k, close))}</Drop>)}</nav>}
          <div className="pn-end">
            {themes}
            <a href={`/r/${t.slug}/carta`} target="_blank" rel="noopener noreferrer" className="btn-ghost sm pn-see"><ExternalLink size={16} /><span>Ver mi menú</span></a>
            <Drop right className="pn-me" label={<><Avatar name={who} photo={account?.photo} /><span className="sr-only">Mi cuenta</span></>}>{(close) => <><div className="pn-who"><b>{who}</b><small>{ROLE_LABEL[r]}</small></div>{mine.map((k) => item(k, close))}{admin}<hr />{looks}{swap}{exit}</>}</Drop>
          </div>
        </div>
        {trial != null && editor && tab !== "suscripcion" && <button type="button" className="adm-trial" onClick={() => setTab("suscripcion")}>{trial > 0 ? `Te quedan ${trial} ${trial === 1 ? "día" : "días"} de prueba.` : "Hoy termina tu prueba."} <b>Elegir mi plan →</b></button>}
      </header>
      {navOpen && <div className="pn-sheet" role="dialog" aria-modal="true" aria-label="Menú del panel"><div className="pn-sheet-top"><Logo size={30} /><button type="button" className="icon-btn ghost" autoFocus onClick={() => setNavOpen(false)} aria-label="Cerrar"><X size={21} /></button></div>
        {groups.map((g) => <div key={g.id}>{g.tabs.length > 1 && <p>{g.name}</p>}{g.tabs.map((k) => item(k))}</div>)}<div><p>{who}</p>{mine.map((k) => item(k))}{admin}</div><div><p>Mis restaurantes</p>{places}</div><div><p>Vista</p>{looks}{swap}{exit}</div></div>}
      <main className="pn-main">
        {canUseCaja(r) && <NewOrders />}
        {old ? <div className="adm-tabs hidden flex-wrap gap-1 sm:flex">{tabs.map((k) => { const I = TAB_INFO[k].icon; return <button key={k} type="button" onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined} className={`inline-flex items-center gap-2 rounded-t-xl font-semibold ${tab === k ? "bg-primary text-primary-foreground" : ""}`}><I size={16} /> {k === "dashboard" ? "Resumen" : label(k)}</button>; })}</div>
          : side.length > 1 && <nav className="pn-sub" aria-label={group?.name ?? "Mi cuenta"}>{side.map((k) => <button key={k} type="button" className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}>{label(k)}</button>)}</nav>}
        <h1 className={old ? "sm:hidden" : tab === "dashboard" ? "sr-only" : ""}>{label(tab)}</h1>
        {posQ.data?.scope?.many && r !== "domiciliario" && !["diseno", "qr", "sedes", "cobros", ...MINE].includes(tab) && <ScopeBar scope={posQ.data.scope} />}
        {tab === "dashboard" && canSeeDashboard(r) && <>{editor && <FirstSteps items={menuQ.data?.items.length ?? null} photos={menuQ.data?.items.filter((i) => i.img).length ?? 0} go={setTab} />}<DashboardPanel welcome={!old && <Welcome who={role.data.name} tabs={tabs} go={setTab} />} items={menuQ.data?.items ?? []} categories={menuQ.data?.categories ?? []} todayOnly={!canSeeAllPeriods(r)} onEditItem={editor ? (id) => { setEditId(id.split("@")[0]!); setTab("menu"); } : undefined} /></>}
        {tab === "caja" && mods?.caja && canUseCaja(r) && <CajaPanel role={r} />}
        {tab === "mesas" && mods?.caja && mods.mesero && canWait(r) && <MeseroPanel role={r} me="" view={mode} />}
        {tab === "cocina" && screenOn && canUseKitchen(r) && <KitchenPanel />}
        {tab === "entregas" && mods?.domicilios && canDeliver(r) && <CourierPanel />}
        {tab === "menu" && canSetStock(r) && <MenuPanel editor={editor} ar={!!mods?.ar} arMax={billing?.pricing.arDishes ?? 10} view={mode} editId={editId} onEdited={() => setEditId(null)} />}
        {tab === "diseno" && editor && <DesignHome />}
        {tab === "qr" && canSeeQr(r) && <QrPanel />}
        {tab === "equipo" && canSeeTeam(r) && <TeamPanel me={r} />}
        {tab === "sedes" && editor && <BranchesPanel />}
        {tab === "ajustes" && editor && mods?.caja && <PosSettingsPanel />}
        {tab === "cobros" && editor && mods?.pagos && <DinerPayPanel />}
        {tab === "cuenta" && <AccountPanel here={t.slug} onClosed={() => window.location.replace("/")} />}
        {tab === "suscripcion" && editor && <SubscriptionPanel onRenew={() => setTab("pagos")} />}
        {tab === "pagos" && editor && <><PaymentsPanel /><CommissionCard /></>}
      </main>
    </div>
  );
}

/** Greeting, shortcuts and the card to share the digital menu. */
function Welcome({ who, tabs, go }: { who: string; tabs: Tab[]; go: (t: Tab) => void }) {
  const { slug } = useTenant(), url = siteAddress(slug, "carta"), [qr, setQr] = useState("");
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 240 }).then(setQr).catch(() => undefined); }, [url]);
  const copy = () => { navigator.clipboard.writeText(url).then(() => toast.success("Enlace copiado")).catch(() => toast.error("No se pudo copiar. Mantén presionado el enlace para copiarlo.")); };
  const quick = ([["caja", "Tomar un pedido"], ["mesas", "Ver las mesas"], ["menu", "Cambiar precios o platos"], ["diseno", "Cambiar el diseño"], ["equipo", "Agregar a alguien del equipo"]] as [Tab, string][]).filter(([k]) => tabs.includes(k)).slice(0, 4);
  return <section className="pn-hello"><div className="pn-hi"><h2>{who ? `Hola, ${who.split(" ")[0]}` : "Hola"}</h2><ul>{quick.map(([k, text]) => { const I = TAB_INFO[k].icon; return <li key={k}><button type="button" onClick={() => go(k)}><I size={21} /><span>{text}</span><ArrowRight size={17} /></button></li>; })}</ul></div>
    <div className="pn-card"><div><h3>Tu menú digital</h3><a href={url} target="_blank" rel="noopener noreferrer">{url.replace(/^https?:\/\//, "")}</a><div className="pn-card-acts"><button type="button" className="btn-fire sm" onClick={copy}><Copy size={16} /> Copiar enlace</button>{tabs.includes("qr") && <button type="button" className="btn-ghost sm" onClick={() => go("qr")}><QrCode size={16} /> Imprimir QR</button>}</div></div>{qr && <img src={qr} alt="Código QR de tu menú" width={120} height={120} />}</div></section>;
}

/** New restaurants: what is left to be ready to sell. It goes away when everything is done. */
function FirstSteps({ items, photos, go }: { items: number | null; photos: number; go: (t: Tab) => void }) {
  const { slug } = useTenant(), site = useQuery(siteQuery).data;
  const [hidden, setHidden] = useState(() => read(`my:${slug}:steps`, ["0", "1"], "0") === "1"), [qr, setQr] = useState(() => read(`my:${slug}:qr-seen`, ["0", "1"], "0") === "1");
  if (hidden || items == null) return null;
  const steps: { ok: boolean; text: string; tab: Tab }[] = [
    { ok: items > 0, text: "Agrega tus platos", tab: "menu" }, { ok: photos >= 3, text: "Ponle foto a tus platos más vendidos", tab: "menu" },
    { ok: !!site?.design, text: "Elige el diseño de tu menú", tab: "diseno" }, { ok: qr, text: "Descarga tu QR y ponlo en las mesas", tab: "qr" },
  ];
  const done = steps.filter((s) => s.ok).length;
  if (done === steps.length) return null;
  return (
    <section className="adm-steps"><div><h3>Deja tu menú listo para vender</h3><p>{done} de {steps.length} pasos</p><span className="adm-bar"><i style={{ width: `${(done / steps.length) * 100}%` }} /></span></div>
      <ul>{steps.map((s) => <li key={s.text} className={s.ok ? "ok" : ""}><button type="button" onClick={() => { if (s.tab === "qr") { keep(`my:${slug}:qr-seen`, "1"); setQr(true); } go(s.tab); }}>{s.text}</button></li>)}</ul>
      <button type="button" className="auth-link" onClick={() => { keep(`my:${slug}:steps`, "1"); setHidden(true); }}>Ocultar</button></section>
  );
}
