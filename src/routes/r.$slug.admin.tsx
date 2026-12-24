import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Armchair, Bike, ChefHat, CheckCircle2, CookingPot, Settings2, Wallet, ExternalLink, LayoutDashboard, LayoutGrid, List, LogOut, Menu as MenuIcon, Moon, Pencil, Plus, Search, Sun, Trash2, UtensilsCrossed, X } from "lucide-react";
import { brandFrom } from "@/lib/brand";
import { useBrand } from "@/lib/brand-context";
import { appClient, adminMenu, saveMenu, deleteMenu, setStock } from "@/lib/app-client";
import { useServerFn } from "@tanstack/react-start";
import { getMyRole } from "@/lib/team.functions";
import { canDeliver, canEditMenu, canSeeAllPeriods, canSeeDashboard, canSeeQr, canSeeTeam, canSetStock, canUseCaja, canUseKitchen, canWait, ROLE_LABEL, type TeamRole } from "@/lib/team-rules";
import { CajaPanel } from "@/components/admin/pos/CajaPanel";
import { KitchenPanel } from "@/components/admin/pos/KitchenPanel";
import { CourierPanel } from "@/components/admin/pos/CourierPanel";
import { MeseroPanel } from "@/components/admin/pos/MeseroPanel";
import { PosSettingsPanel } from "@/components/admin/pos/PosSettingsPanel";
import { usePosSettings } from "@/components/admin/pos/shared";
import { LoginForm } from "@/components/admin/LoginForm";
import { TeamPanel } from "@/components/admin/TeamPanel";
import { MyPassword } from "@/components/admin/MyPassword";
import { QrPanel } from "@/components/admin/QrPanel";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { PaymentsPanel, SubscriptionPanel } from "@/components/admin/BillingPanels";
import { DashboardPanel } from "@/components/admin/DashboardPanel";
import { SuperAdminMenu, SuperAdminPanel, useSaSection } from "@/components/admin/SuperAdminPanel";
import { LockedScreen } from "@/components/admin/LockedScreen";
import type { LockInfo } from "@/lib/service";
import { MENU, fmt } from "@/data/menu";
import { allItems, toRow, type AdminItem, type MenuRow, type Stock } from "@/lib/menu-merge";

export const Route = createFileRoute("/r/$slug/admin")({
  ssr: false,
  head: ({ matches }) => ({
    meta: [
      { title: `Panel de administración · ${brandFrom(matches).name}` },
      { name: "description", content: `Edita la carta de ${brandFrom(matches).name}: platos, precios, visibilidad y agotados.` },
      { property: "og:title", content: `Panel de administración · ${brandFrom(matches).name}` },
      { property: "og:description", content: `Gestión de la carta de ${brandFrom(matches).name}.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminGate,
});

function AdminGate() {
  const [state, setState] = useState<"loading" | "in" | "out">("loading");
  const [lock, setLock] = useState<LockInfo | null>(null);
  useEffect(() => {
    appClient.auth.getUser().then(({ data }) => { setLock(data.locked); setState(data.user ? "in" : "out"); }).catch(() => setState("out"));
    const { data: sub } = appClient.auth.onAuthStateChange((ev, session) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") setState(session ? "in" : "out"); });
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (state !== "in") return;
    // Suspended or reactivated while the panel is open: it closes or comes back by itself.
    const t = setInterval(() => { appClient.auth.getUser().then(({ data }) => { if (data.user) setLock(data.locked); }).catch(() => {}); }, 60_000);
    return () => clearInterval(t);
  }, [state]);
  if (state === "loading") return <main className="min-h-screen grid place-items-center text-muted-foreground">Cargando…</main>;
  if (lock) return <LockedScreen lock={lock} onBack={() => { setLock(null); setState("out"); void appClient.auth.signOut(); }} />;
  return state === "in" ? <Admin /> : <LoginForm onLocked={setLock} />;
}

type Theme = "happy" | "dark" | "light";
type Mode = "tarjetas" | "clasico";
const ROWS_KEY = ["admin-menu-rows"];

function Admin() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [theme, setTheme] = useState<Theme>("happy");
  const [mode, setMode] = useState<Mode>("tarjetas");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [editing, setEditing] = useState<AdminItem | null>(null);

  useEffect(() => {
    try {
      const t = localStorage.getItem("hw-theme"); if (t === "happy" || t === "dark" || t === "light") setTheme(t);
      const m = localStorage.getItem("hw-admin-mode"); if (m === "tarjetas" || m === "clasico") setMode(m);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { document.documentElement.dataset["theme"] = theme; try { localStorage.setItem("hw-theme", theme); } catch { /* ignore */ } }, [theme]);
  useEffect(() => { try { localStorage.setItem("hw-admin-mode", mode); } catch { /* ignore */ } }, [mode]);

  const fetchRole = useServerFn(getMyRole);
  const [tab, setTab] = useState<"dashboard" | "caja" | "mesas" | "cocina" | "entregas" | "menu" | "qr" | "team" | "ajustes" | "me" | "sub" | "pay" | "super">("dashboard");
  const role = useQuery({
    queryKey: ["my-role"],
    queryFn: async () => {
      const { data: u } = await appClient.auth.getUser();
      const { role, name } = await fetchRole();
      return { role: role as TeamRole | null, email: u.user?.email ?? "", name: name ?? "" };
    },
  });
  const [seen, setSeen] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const headRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const h = headRef.current; if (!h) return;
    const set = () => document.documentElement.style.setProperty("--admh", `${h.offsetHeight}px`);
    set(); const ro = new ResizeObserver(set); ro.observe(h); return () => ro.disconnect();
  }, []);
  const r = role.data?.role;
  const editor = canEditMenu(r);

  const rowsQ = useQuery({
    queryKey: ROWS_KEY,
    queryFn: async () => adminMenu(),
  });
  const items = useMemo(() => allItems(MENU, rowsQ.data?.rows ?? [], rowsQ.data?.stock), [rowsQ.data]);
  const filtered = useMemo(() => {
    const n = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const t = n(q.trim());
    return items.filter((i) => (cat === "all" || i.categoryId === cat) && (!t || n(`${i.name} ${i.desc ?? ""}`).includes(t)));
  }, [items, q, cat]);

  const done = () => { qc.invalidateQueries({ queryKey: ROWS_KEY }); qc.invalidateQueries({ queryKey: ["menu-rows"] }); };
  const save = useMutation({
    mutationFn: async (i: AdminItem) => { await saveMenu(toRow(i)); },
    onSuccess: done,
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const stock = useMutation({
    mutationFn: async (i: AdminItem) => { await setStock(i.id, i.soldOut); },
    onSuccess: (_d, i) => { done(); toast.success(i.soldOut ? `${i.name} marcado como agotado` : `${i.name} disponible de nuevo`); },
    onError: () => toast.error("No se pudo cambiar la disponibilidad"),
  });
  const del = useMutation({
    mutationFn: async (i: AdminItem) => { await deleteMenu(toRow(i)); },
    onSuccess: () => { done(); toast.success("Plato eliminado"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo eliminar"),
  });

  const { name, logoSrc, info } = useBrand();
  const logout = async () => { await qc.cancelQueries(); qc.clear(); await appClient.auth.signOut(); nav({ to: "/admin", replace: true }); };
  const [toRemove, setToRemove] = useState<AdminItem | null>(null);
  const remove = (i: AdminItem) => setToRemove(i);
  const newItem = (): AdminItem => ({ id: `custom-${crypto.randomUUID().slice(0, 8)}`, name: "", price: 0, categoryId: cat === "all" ? MENU[0]!.id : cat, visible: true, soldOut: false, isCustom: true, sort: 10000 + items.length });
  useEffect(() => {
    if (cat !== "all" || tab !== "menu") { setSeen(null); return; }
    const onScroll = () => {
      if (window.scrollY < 40) { setSeen(null); return; }
      const top = (headRef.current?.offsetHeight ?? 0) + 150;
      let cur: string | null = null;
      document.querySelectorAll<HTMLElement>("[data-cat]").forEach((el) => { if (el.getBoundingClientRect().top <= top) cur = el.dataset["cat"] ?? cur; });
      setSeen(cur);
    };
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [cat, tab, mode]);
  const shown = cat === "all" ? (seen ?? "all") : cat;
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".adm-cats");
    const b = nav?.querySelector<HTMLElement>(`button[data-id="${shown}"]`);
    if (nav && b) nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.clientWidth / 2, behavior: "smooth" });
  }, [shown]);
  const [saAt, setSaAt] = useSaSection();
  const [saFolded, setSaFolded] = useState(() => { try { return localStorage.getItem("hw-sa-folded") === "1"; } catch { return false; } });
  const foldSa = (v: boolean) => { setSaFolded(v); try { localStorage.setItem("hw-sa-folded", v ? "1" : "0"); } catch { /* ignore */ } };
  const isSa = r === "superadmin";
  const posQ = usePosSettings(!!r);
  const mods = posQ.data?.modules;
  const screenOn = !!mods?.cocina && !!posQ.data?.pos.kitchenScreen;
  // Each role sees only its tabs; Caja, Cocina and Entregas appear only with their modules.
  const tabs = ([
    ...(canSeeDashboard(r) ? [["dashboard", "Dashboard"]] : []),
    ...(mods?.caja && canUseCaja(r) ? [["caja", "Caja"]] : []),
    ...(mods?.caja && mods?.mesero && canWait(r) ? [["mesas", "Mesas"]] : []),
    ...(mods?.caja && screenOn && canUseKitchen(r) ? [["cocina", "Cocina"]] : []),
    ...(mods?.domicilios && canDeliver(r) ? [["entregas", "Mis entregas"]] : []),
    ...(canSetStock(r) ? [["menu", editor ? "Editar menú" : "Disponibilidad"]] : []),
    ...(canSeeQr(r) ? [["qr", "Menú Digital QR"]] : []),
    ...(canSeeTeam(r) ? [["team", "Equipo y accesos"]] : []),
    ...(mods?.caja && editor ? [["ajustes", "Ajustes de caja"]] : []),
    ["me", "Mi cuenta"],
    ...(editor ? [["sub", "Suscripción"], ["pay", "Pagos"]] : []),
  ] as const) as readonly (readonly [string, string])[];
  // Land on the first tab this role can use (riders on their deliveries, kitchen on the board, cashiers on the till).
  const landed = useRef(false);
  useEffect(() => {
    if (!r || posQ.isLoading) return;
    const keys = tabs.map(([k]) => k);
    const preferred = r === "mesero" ? "mesas" : r === "domiciliario" ? "entregas" : r === "cocina" ? "cocina" : r === "caja" || r === "staff" ? "caja" : "dashboard";
    if (!landed.current || (!keys.includes(tab) && !(tab === "super" && r === "superadmin"))) setTab((keys.includes(preferred) ? preferred : keys[0]) as typeof tab);
    landed.current = true;
  }, [r, posQ.isLoading, tabs.map(([k]) => k).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const catName = (id: string) => MENU.find((c) => c.id === id)?.name ?? id;
  const catImg = (id: string) => MENU.find((c) => c.id === id)?.img;

  if (role.data && !r) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border bg-card p-8 text-center space-y-4">
          <h1 className="text-xl text-primary">Sin permiso</h1>
          <p className="text-muted-foreground text-sm">La cuenta {role.data.email} no tiene acceso al panel. Pide al administrador que te dé acceso.</p>
          <button className="btn-ghost" onClick={logout}>Cerrar sesión</button>
        </div>
      </main>
    );
  }

  return (
    <div className={`adm min-h-screen ${mode === "clasico" ? "adm-clasico" : ""} ${isSa ? `has-sa ${saFolded ? "sa-folded" : ""}` : ""}`}>
      <header ref={headRef} className="sticky top-0 z-30 border-b bg-[var(--glass)] backdrop-blur-md">
        <div className="adm-head mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link to="/" title="Ver la carta"><img src={logoSrc} alt={name} className="h-14 w-14 object-contain" /></Link>
          <div className="mr-auto">
            <h1 className="text-lg text-[var(--amber)]">
              Panel de administración
            </h1>
            <p className="text-xs text-muted-foreground">{role.data?.name || role.data?.email}{r && ` · ${ROLE_LABEL[r]}`}</p>
          </div>
          <div className="theme-seg" role="group" aria-label="Modo">
            <button className={mode === "tarjetas" ? "on" : ""} onClick={() => setMode("tarjetas")} title="Vista de tarjetas" aria-label="Vista de tarjetas"><LayoutGrid size={15} /></button>
            <button className={mode === "clasico" ? "on" : ""} onClick={() => setMode("clasico")} title="Vista clásica (lista)" aria-label="Vista clásica (lista)"><List size={15} /></button>
          </div>
          <div className="theme-seg" role="group" aria-label="Tema">
            <button className={theme === "happy" ? "on" : ""} onClick={() => setTheme("happy")} title={`Tema ${name}`} aria-label={`Tema ${name}`}><CookingPot size={15} /></button>
            <button className={theme === "dark" ? "on" : ""} onClick={() => setTheme("dark")} title="Tema oscuro" aria-label="Tema oscuro"><Moon size={15} /></button>
            <button className={theme === "light" ? "on" : ""} onClick={() => setTheme("light")} title="Tema claro" aria-label="Tema claro"><Sun size={15} /></button>
          </div>
          <a href="/carta" target="_blank" rel="noopener noreferrer" className="icon-btn ghost" title="Abrir la carta" aria-label="Abrir la carta"><ExternalLink size={17} /></a>
          <div className="relative sm:hidden">
            <button className="icon-btn ghost" onClick={() => setNavOpen(!navOpen)} aria-label="Secciones del panel" aria-expanded={navOpen}><MenuIcon size={18} /></button>
            {navOpen && <div className="absolute right-0 top-12 z-40 w-56 overflow-hidden rounded-xl border bg-background shadow-xl">
              {tabs.map(([k, label]) => (
                <button key={k} onClick={() => { setTab(k as typeof tab); setNavOpen(false); }} className={`block w-full px-4 py-3 text-left font-semibold ${tab === k ? "bg-primary text-primary-foreground" : "hover:bg-[var(--card2)]"}`} style={{ fontFamily: "var(--font-head)" }}>{label}</button>
              ))}
            </div>}
          </div>
          <button className="icon-btn ghost" onClick={logout} title="Cerrar sesión" aria-label="Cerrar sesión"><LogOut size={17} /></button>
        </div>
      </header>

      <ConfirmDialog open={!!toRemove} title="¿Eliminar este plato?" text={toRemove ? `"${toRemove.name}" dejará de aparecer en la carta.` : ""}
        onCancel={() => setToRemove(null)} onConfirm={() => { if (toRemove) del.mutate(toRemove); setToRemove(null); }} />
      {isSa && <SuperAdminMenu at={tab === "super" ? saAt : null} folded={saFolded} onFold={foldSa} onGo={(id) => { setSaAt(id); setTab("super"); window.scrollTo({ top: 0, behavior: "instant" }); }} />}
      <main className="adm-main mx-auto max-w-6xl px-4 py-6">
        {tab !== "dashboard" && tab !== "super" && <h2 className="mb-2 text-xl text-[var(--amber)] sm:hidden">{tabs.find(([k]) => k === tab)?.[1]}</h2>}
        <div className="adm-tabs hidden flex-wrap gap-1 sm:flex">
          {tabs.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k as typeof tab)} className={`inline-flex items-center gap-2 rounded-t-xl px-5 py-2.5 font-semibold ${tab === k ? "bg-primary text-primary-foreground" : "bg-[var(--card2)] text-muted-foreground"}`} style={{ fontFamily: "var(--font-head)" }}>
              {k === "dashboard" && <LayoutDashboard size={17} />} {k === "caja" && <Wallet size={17} />} {k === "mesas" && <Armchair size={17} />} {k === "cocina" && <ChefHat size={17} />} {k === "entregas" && <Bike size={17} />} {k === "ajustes" && <Settings2 size={17} />} {k === "menu" && <UtensilsCrossed size={17} />} {label}
            </button>
          ))}
        </div>
        {tab === "caja" && r && mods?.caja && canUseCaja(r) && <CajaPanel role={r} />}
        {tab === "mesas" && r && mods?.caja && mods?.mesero && canWait(r) && <MeseroPanel role={r} me="" view={mode} />}
        {tab === "cocina" && r && screenOn && canUseKitchen(r) && <KitchenPanel />}
        {tab === "entregas" && r && mods?.domicilios && canDeliver(r) && <CourierPanel />}
        {tab === "ajustes" && editor && mods?.caja && <PosSettingsPanel />}
        {tab === "dashboard" && canSeeDashboard(r) && <DashboardPanel items={items} todayOnly={!canSeeAllPeriods(r)} onEditItem={editor ? (id) => { const item = items.find((i) => i.id === id.replace(/@grande$/, "")); if (item) setEditing(item); } : undefined} />}
        {tab === "sub" && editor && <SubscriptionPanel onRenew={() => setTab("pay")} />}
        {tab === "pay" && editor && <PaymentsPanel />}
        {tab === "super" && isSa && <SuperAdminPanel at={saAt} onGo={setSaAt} />}
        {tab === "team" && r && <TeamPanel me={r} />}
        {tab === "qr" && canSeeQr(r) && <QrPanel />}
        {tab === "me" && <MyPassword email={role.data?.email ?? ""} name={role.data?.name ?? ""} />}
        {tab === "menu" && canSetStock(r) && <section className={"border bg-card p-4 rounded-b-2xl rounded-tr-2xl"}>
          <div className="max-sm:sticky max-sm:z-20 max-sm:-mx-4 max-sm:px-4 max-sm:pt-2 max-sm:pb-1 max-sm:bg-background max-sm:shadow-[0_8px_12px_-8px_oklch(0_0_0/0.5)]" style={{ top: "var(--admh, 0px)" }}>
          <div className="flex flex-wrap gap-3">
            <label className="relative flex-1 min-w-[220px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input className="adm-field !pl-9" placeholder="Buscar plato…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar plato" />
            </label>
            {editor && <button className="btn-fire" onClick={() => setEditing(newItem())}><Plus size={17} /> Agregar plato</button>}
          </div>
          <div className="catnav adm-cats mt-3">
            {[{ id: "all", name: "Todas" }, ...MENU].map((c) => (
              <button key={c.id} data-id={c.id} onClick={() => { setCat(c.id); window.scrollTo({ top: 0 }); }}
                className={shown === c.id ? "active" : ""}>
                {c.name} <span className="opacity-60">{c.id === "all" ? items.length : items.filter((i) => i.categoryId === c.id).length}</span>
              </button>
            ))}
          </div>
          </div>

          {rowsQ.isLoading ? <p className="py-10 text-center text-muted-foreground">Cargando la carta…</p>
            : rowsQ.isError ? <p className="py-10 text-center text-destructive">No se pudo cargar la carta.</p>
            : filtered.length === 0 ? <p className="py-10 text-center text-muted-foreground">No hay platos con ese filtro.</p>
            : mode === "tarjetas" ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((i, n) => (
                  <article key={i.id} data-cat={n === 0 || filtered[n - 1]?.categoryId !== i.categoryId ? i.categoryId : undefined} className={`overflow-hidden rounded-xl border bg-[var(--card2)] ${!i.visible ? "opacity-70" : ""}`}>
                    <img src={i.img ?? catImg(i.categoryId)} alt="" loading="lazy" className="h-40 w-full object-cover" />
                    <div className="space-y-3 p-3.5">
                      <div>
                        <h3 className="text-base leading-tight">{i.name}</h3>
                        <p className="text-xs text-muted-foreground">{catName(i.categoryId)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">Precio:</span>{i.priceLarge ? <><span className="rounded-md bg-card px-2.5 py-1">Medio {fmt(i.price)}</span><span className="rounded-md bg-card px-2.5 py-1">Grande {fmt(i.priceLarge)}</span></> : <span className="rounded-md bg-card px-2.5 py-1">{fmt(i.price)}</span>}</div>
                      {editor && <div className="grid grid-cols-2 gap-2">
                        <button className="inline-flex items-center justify-center gap-1.5 rounded-md bg-primary py-1.5 text-sm font-semibold text-primary-foreground" onClick={() => setEditing(i)}><Pencil size={14} /> Editar</button>
                        <button className="inline-flex items-center justify-center gap-1.5 rounded-md bg-destructive py-1.5 text-sm font-semibold text-foreground" onClick={() => remove(i)}><Trash2 size={14} /> Eliminar</button>
                      </div>}
                      <div className="flex items-center justify-between text-xs">
                        {editor ? <VisibleToggle i={i} onChange={(v) => save.mutate({ ...i, visible: v })} label /> : <span className="text-muted-foreground">{i.visible ? "En la carta" : "Oculto"}</span>}
                        <select aria-label="Disponibilidad" value={i.soldOut ? "out" : "ok"} onChange={(e) => stock.mutate({ ...i, soldOut: e.target.value === "out" })}
                          className={`rounded-md border bg-card px-2 py-1 font-semibold ${i.soldOut ? "text-destructive" : "text-[var(--wa)]"}`}>
                          <option value="ok">✓ Disponible</option>
                          <option value="out">⚠ Agotado</option>
                        </select>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {filtered.map((i, n) => (
                  <article key={i.id} data-cat={n === 0 || filtered[n - 1]?.categoryId !== i.categoryId ? i.categoryId : undefined} className={`flex items-center gap-4 rounded-2xl border p-3 ${i.soldOut ? "bg-[color-mix(in_oklab,var(--amber)_8%,var(--card2))]" : "bg-[var(--card2)]"}`}>
                    <img src={i.img ?? catImg(i.categoryId)} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-base" style={{ textTransform: "none" }}>{i.name}</h3>
                      <p className="text-sm text-muted-foreground">{i.priceLarge ? `M ${fmt(i.price)} · G ${fmt(i.priceLarge)}` : fmt(i.price)} · {catName(i.categoryId)}{!i.visible && " · Oculto"}</p>
                    </div>
                    <button onClick={() => stock.mutate({ ...i, soldOut: !i.soldOut })} title={i.soldOut ? "Marcar disponible" : "Marcar agotado"}
                      className={`${editor ? "hidden sm:inline-flex" : "inline-flex"} items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold ${i.soldOut ? "bg-[var(--amber)] text-primary-foreground" : "border text-muted-foreground"}`}>
                      {i.soldOut ? <><AlertTriangle size={15} /> Agotado</> : <><CheckCircle2 size={15} /> Disponible</>}
                    </button>
                    {editor && <><VisibleToggle i={i} onChange={(v) => save.mutate({ ...i, visible: v })} />
                    <button className="grid h-10 w-10 place-items-center rounded-xl bg-card text-[var(--amber)]" onClick={() => setEditing(i)} aria-label={`Editar ${i.name}`}><Pencil size={17} /></button>
                    <button className="grid h-10 w-10 place-items-center rounded-xl bg-card text-destructive" onClick={() => remove(i)} aria-label={`Eliminar ${i.name}`}><Trash2 size={17} /></button></>}
                  </article>
                ))}
              </div>
            )}
        </section>}
      </main>

      <footer className="px-4 pb-8 pt-4 text-center text-sm text-muted-foreground">
        <p>© 2026 {[name, info.tagShort].filter(Boolean).join(" · ")} - Todos los derechos reservados.</p>
        <p>Sitio desarrollado por <a className="foot-link" href="https://www.xatrix.co/" target="_blank" rel="noopener noreferrer">Xatrix.co</a></p>
      </footer>

      {editing && editor && <EditDialog item={editing} isNew={!items.some((x) => x.id === editing.id)} onClose={() => setEditing(null)}
        onSave={(i) => save.mutate(i, { onSuccess: () => { toast.success("Plato guardado"); setEditing(null); } })} busy={save.isPending} />}
    </div>
  );
}

function VisibleToggle({ i, onChange, label }: { i: AdminItem; onChange: (v: boolean) => void; label?: boolean }) {
  return (
    <button className="inline-flex items-center gap-2" onClick={() => onChange(!i.visible)} role="switch" aria-checked={i.visible} aria-label={i.visible ? "Ocultar de la carta" : "Mostrar en la carta"}>
      <span className={`adm-switch ${i.visible ? "on" : ""}`} />
      {label && <span>{i.visible ? "Mostrar" : "No mostrar"}</span>}
    </button>
  );
}

async function shrink(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

function EditDialog({ item, isNew, onClose, onSave, busy }: { item: AdminItem; isNew: boolean; onClose: () => void; onSave: (i: AdminItem) => void; busy: boolean }) {
  const [f, setF] = useState(item);
  const set = <K extends keyof AdminItem>(k: K, v: AdminItem[K]) => setF((p) => ({ ...p, [k]: v }));
  const [uploading, setUploading] = useState(false);
  const [sized, setSized] = useState(!!item.priceLarge);
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast.error("Usa una foto JPG, PNG o WEBP"); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("La foto supera 5 MB"); return; }
    setUploading(true);
    try { set("img", await shrink(file)); } catch { toast.error("No se pudo leer la foto"); } finally { setUploading(false); }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = f.name.trim().slice(0, 80);
    if (!name) { toast.error("Escribe el nombre del plato"); return; }
    if (!Number.isFinite(f.price) || f.price < 0 || f.price > 2_000_000) { toast.error("Precio no válido"); return; }
    if (sized && (!Number.isFinite(f.priceLarge) || (f.priceLarge ?? 0) <= 0 || (f.priceLarge ?? 0) > 2_000_000)) { toast.error("Precio Grande no válido"); return; }
    if (f.cost !== undefined && (!Number.isFinite(f.cost) || f.cost < 0 || f.cost > 2_000_000)) { toast.error("Costo de insumos no válido"); return; }
    if (sized && f.costLarge !== undefined && (!Number.isFinite(f.costLarge) || f.costLarge < 0 || f.costLarge > 2_000_000)) { toast.error("Costo Grande no válido"); return; }
    const img = f.img?.trim();
    if (img && !/^https:\/\//.test(img) && !img.startsWith("data:image/") && img !== item.img) { toast.error("La foto debe ser un enlace https://"); return; }
    onSave({ ...f, name, price: Math.round(f.price), priceLarge: sized ? Math.round(f.priceLarge ?? 0) : undefined, cost: f.cost === undefined ? undefined : Math.round(f.cost), costLarge: sized && f.costLarge !== undefined ? Math.round(f.costLarge) : undefined, desc: f.desc?.trim().slice(0, 400) || undefined, tag: f.tag?.trim().slice(0, 30) || undefined, serves: f.serves?.trim().slice(0, 30) || undefined, img: img || undefined });
  };
  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <form className="sheet" role="dialog" aria-modal="true" aria-label={isNew ? "Agregar plato" : "Editar plato"} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <button type="button" className="sheet-x" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        <div className="sheet-body space-y-3">
          <h3 className="sheet-title">{isNew ? "Agregar plato" : "Editar plato"}</h3>
          <label className="block text-sm">Nombre<input className="adm-field mt-1" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} /></label>
          <label className="block text-sm">Categoría
            <select className="adm-field mt-1" value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
              {MENU.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={sized} onChange={(e) => { setSized(e.target.checked); if (e.target.checked && !f.priceLarge) set("priceLarge", f.price); }} /> Se vende en dos tamaños (Medio y Grande)</label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">{sized ? "Precio Medio (COP)" : "Precio (COP)"}<input className="adm-field mt-1" type="number" min={0} step={500} value={f.price} onChange={(e) => set("price", Number(e.target.value))} /></label>
            {sized && <label className="block text-sm">Precio Grande (COP)<input className="adm-field mt-1" type="number" min={0} step={500} value={f.priceLarge ?? ""} onChange={(e) => set("priceLarge", e.target.value === "" ? undefined : Number(e.target.value))} /></label>}
          </div>
          <p className="text-sm">Costo de insumos (COP) <span className="text-muted-foreground">· opcional, solo visible aquí</span></p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">{sized ? "Costo Medio" : "Costo"}<input className="adm-field mt-1" type="number" min={0} max={2000000} step={500} value={f.cost ?? ""} onChange={(e) => set("cost", e.target.value === "" ? undefined : Number(e.target.value))} placeholder="Ej: 18.000" /></label>
            {sized && <label className="block text-sm">Costo Grande<input className="adm-field mt-1" type="number" min={0} max={2000000} step={500} value={f.costLarge ?? ""} onChange={(e) => set("costLarge", e.target.value === "" ? undefined : Number(e.target.value))} placeholder="Ej: 24.000" /></label>}
          </div>
          <label className="block text-sm">Descripción<textarea className="adm-field mt-1" rows={3} value={f.desc ?? ""} onChange={(e) => set("desc", e.target.value)} maxLength={400} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">Etiqueta<input className="adm-field mt-1" placeholder="Nuevo" value={f.tag ?? ""} onChange={(e) => set("tag", e.target.value)} /></label>
            <label className="block text-sm">Porción<input className="adm-field mt-1" placeholder="2 personas" value={f.serves ?? ""} onChange={(e) => set("serves", e.target.value)} /></label>
          </div>
          <div className="space-y-2 text-sm">
            <span>Foto</span>
            <div className="flex items-center gap-3">
              {f.img && <img src={f.img} alt="Vista previa" className="h-20 w-20 rounded-lg object-cover border" />}
              <label className="btn-ghost cursor-pointer">
                {uploading ? "Procesando…" : "Subir foto"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} disabled={uploading} aria-label="Subir foto desde el dispositivo" />
              </label>
              {f.img && <button type="button" className="btn-ghost" onClick={() => set("img", undefined)}>Quitar</button>}
            </div>
            <input className="adm-field" placeholder="…o pega un enlace https://" value={f.img && /^https?:/.test(f.img) ? f.img : ""} onChange={(e) => set("img", e.target.value || undefined)} aria-label="Enlace de la foto" />
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.visible} onChange={(e) => set("visible", e.target.checked)} /> Mostrar en la carta</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.soldOut} onChange={(e) => set("soldOut", e.target.checked)} /> Agotado</label>
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
            <button className="btn-fire grow justify-center" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
