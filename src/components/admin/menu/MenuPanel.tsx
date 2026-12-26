import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Box, CheckCircle2, ImageOff, Pencil, Plus, Search, Sparkles, Tags, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useStaffLive } from "@/components/admin/pos/shared";
import { adminMenu, deleteMenu, saveMenu, setStock } from "@/lib/app-client";
import { fmt } from "@/lib/money";
import { fromPrice, sizeGroup, variablePrice, type AdminItem } from "@/lib/menu";
import { uid } from "@/lib/uid";
import { useSignInOptions } from "@/components/admin/LoginForm";
import { AiDialog } from "./AiDialog";
import { CategoriesDialog } from "./CategoriesDialog";
import { ItemEditor } from "./ItemEditor";

export const MENU_KEY = ["admin-menu"] as const;
export const useAdminMenu = (enabled = true) => useQuery({ queryKey: MENU_KEY, queryFn: () => adminMenu(), enabled });
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const EMPTY = { categories: [], items: [] };

function VisibleToggle({ i, onChange, label }: { i: AdminItem; onChange: (v: boolean) => void; label?: boolean }) {
  return (
    <button type="button" className="inline-flex items-center gap-2" onClick={() => onChange(!i.visible)} role="switch" aria-checked={i.visible} aria-label={i.visible ? "Ocultar de la carta" : "Mostrar en la carta"}>
      <span className={`adm-switch ${i.visible ? "on" : ""}`} />{label && <span>{i.visible ? "Mostrar" : "No mostrar"}</span>}
    </button>
  );
}

/** The menu: search, categories, sold out and the dish editor. Kitchen and till only change availability. */
export function MenuPanel({ editor, ar, arMax, view, editId, onEdited }: { editor: boolean; ar: boolean; arMax: number; view: "tarjetas" | "clasico"; editId: string | null; onEdited: () => void }) {
  const qc = useQueryClient(), menuQ = useAdminMenu(), menu = menuQ.data ?? EMPTY;
  const [q, setQ] = useState(""), [cat, setCat] = useState("all"), [seen, setSeen] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminItem | null>(null), [toRemove, setToRemove] = useState<AdminItem | null>(null), [cats, setCats] = useState(false), [ai, setAi] = useState(false), hasAi = !!useSignInOptions().data?.ai;
  const bar = useRef<HTMLDivElement>(null);
  useStaffLive({ menu: [MENU_KEY] });
  const refresh = () => { void qc.invalidateQueries({ queryKey: MENU_KEY }); void qc.invalidateQueries({ queryKey: ["menu"] }); };
  const fail = (e: unknown) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); };
  const save = useMutation({ mutationFn: (i: AdminItem) => saveMenu(i), onSuccess: refresh, onError: fail });
  const stock = useMutation({ mutationFn: (i: AdminItem) => setStock(i.id, i.soldOut), onSuccess: (_d, i) => { refresh(); toast.success(i.soldOut ? `${i.name} marcado como agotado` : `${i.name} disponible de nuevo`); }, onError: fail });
  const del = useMutation({ mutationFn: (i: AdminItem) => deleteMenu(i.id), onSuccess: () => { refresh(); toast.success("Plato eliminado"); }, onError: fail });

  useEffect(() => { if (!editId || !menuQ.data) return; const i = menuQ.data.items.find((x) => x.id === editId); if (i && editor) setEditing(i); onEdited(); }, [editId, menuQ.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const byCat = useMemo(() => new Map(menu.categories.map((c) => [c.id, c])), [menu]);
  const items = useMemo(() => {
    const order = new Map(menu.categories.map((c, n) => [c.id, n]));
    return [...menu.items].sort((a, b) => (order.get(a.categoryId) ?? 0) - (order.get(b.categoryId) ?? 0) || a.sort - b.sort);
  }, [menu]);
  const shownItems = useMemo(() => { const t = norm(q.trim()); return items.filter((i) => (cat === "all" || i.categoryId === cat) && (!t || norm(`${i.name} ${i.desc ?? ""}`).includes(t))); }, [items, q, cat]);
  const add = () => {
    const c = cat === "all" ? menu.categories[0]?.id : cat;
    if (!c) { toast.message("Primero crea una categoría, por ejemplo «Platos fuertes»."); setCats(true); return; }
    setEditing({ id: `plato-${uid().slice(0, 8)}`, name: "", price: 0, categoryId: c, visible: true, soldOut: false, options: [], sort: (menu.items.filter((i) => i.categoryId === c).at(-1)?.sort ?? 0) + 10 });
  };

  useEffect(() => {
    if (cat !== "all") { setSeen(null); return; }
    const onScroll = () => {
      const top = (bar.current?.getBoundingClientRect().bottom ?? 0) + 60;
      let cur: string | null = null;
      if (scrollY >= 40) document.querySelectorAll<HTMLElement>("[data-cat]").forEach((el) => { if (el.getBoundingClientRect().top <= top) cur = el.dataset["cat"] ?? cur; });
      setSeen(cur);
    };
    onScroll(); addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, [cat, view]);
  const at = cat === "all" ? (seen ?? "all") : cat;
  useEffect(() => {
    const nav = bar.current?.querySelector<HTMLElement>(".adm-cats"), b = nav?.querySelector<HTMLElement>(`button[data-id="${at}"]`);
    if (nav && b) nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.clientWidth / 2, behavior: "smooth" });
  }, [at]);

  const price = (i: AdminItem) => { const s = sizeGroup(i); return s ? s.choices.map((c) => `${c.name} ${fmt(c.price)}`).join(" · ") : `${variablePrice(i) ? "Desde " : ""}${fmt(fromPrice(i))}`; };
  const pic = (i: AdminItem, cls: string) => { const src = i.img ?? byCat.get(i.categoryId)?.img; return src ? <img src={src} alt="" loading="lazy" className={cls} /> : <span className={`${cls} ed-nopic`}><ImageOff size={22} /></span>; };
  const first = (i: AdminItem, n: number) => (n === 0 || shownItems[n - 1]?.categoryId !== i.categoryId ? i.categoryId : undefined);
  return (
    <section className="rounded-b-2xl rounded-tr-2xl border bg-card p-4">
      <div ref={bar} className="max-sm:sticky max-sm:z-20 max-sm:-mx-4 max-sm:bg-background max-sm:px-4 max-sm:pb-1 max-sm:pt-2" style={{ top: "var(--admh, 0px)" }}>
        <div className="flex flex-wrap gap-3">
          <label className="relative min-w-[200px] flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input className="adm-field !pl-9" placeholder="Buscar plato…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar plato" />
          </label>
          {editor && <>{hasAi && <button type="button" className="btn-ghost" onClick={() => setAi(true)}><Sparkles size={17} /> Asistente</button>}<button type="button" className="btn-ghost" onClick={() => setCats(true)}><Tags size={17} /> Categorías</button><button type="button" className="btn-fire" onClick={add}><Plus size={17} /> Agregar plato</button></>}
        </div>
        <div className="catnav adm-cats mt-3">
          {[{ id: "all", name: "Todas" }, ...menu.categories].map((c) => (
            <button key={c.id} type="button" data-id={c.id} className={at === c.id ? "active" : ""} onClick={() => { setCat(c.id); scrollTo({ top: 0 }); }}>{c.name} <span className="opacity-60">{c.id === "all" ? items.length : items.filter((i) => i.categoryId === c.id).length}</span></button>
          ))}
        </div>
      </div>
      {menuQ.isLoading ? <p className="py-10 text-center text-muted-foreground">Cargando la carta…</p>
        : menuQ.isError ? <p className="py-10 text-center text-destructive">No se pudo cargar la carta. <button type="button" className="underline" onClick={() => void menuQ.refetch()}>Reintentar</button></p>
        : !items.length ? <div className="ed-empty"><b>Tu carta está vacía</b><p>Crea una categoría y agrega tu primer plato. Aparece en tu página al instante.</p>{editor && <button type="button" className="btn-fire" onClick={add}><Plus size={17} /> Empezar</button>}{editor && hasAi && <button type="button" className="btn-ghost" onClick={() => setAi(true)}><Sparkles size={17} /> Leer mi carta desde una foto</button>}</div>
        : !shownItems.length ? <p className="py-10 text-center text-muted-foreground">No hay platos con ese filtro.</p>
        : view === "tarjetas" ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shownItems.map((i, n) => (
              <article key={i.id} data-cat={first(i, n)} className={`ed-card ${i.visible ? "" : "opacity-70"}`}>
                {pic(i, "h-40 w-full object-cover")}{i.model && <span className="ed-3d"><Box size={13} /> 3D</span>}
                <div className="space-y-3 p-3.5">
                  <div><h3 className="text-base leading-tight">{i.name}</h3><p className="text-xs text-muted-foreground">{byCat.get(i.categoryId)?.name}</p></div>
                  <p className="text-sm font-semibold">{price(i)}</p>
                  {editor && <div className="grid grid-cols-[1fr_auto] gap-2">
                    <button type="button" className="btn-fire sm justify-center" onClick={() => setEditing(i)}><Pencil size={14} /> Editar</button>
                    <button type="button" className="ed-ico risk" onClick={() => setToRemove(i)} aria-label={`Eliminar ${i.name}`}><Trash2 size={16} /></button>
                  </div>}
                  <div className="flex items-center justify-between text-xs">
                    {editor ? <VisibleToggle i={i} label onChange={(v) => save.mutate({ ...i, visible: v })} /> : <span className="text-muted-foreground">{i.visible ? "En la carta" : "Oculto"}</span>}
                    <button type="button" className={`ed-stock ${i.soldOut ? "out" : ""}`} aria-pressed={i.soldOut} onClick={() => stock.mutate({ ...i, soldOut: !i.soldOut })}>{i.soldOut ? "Agotado" : "Disponible"}</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {shownItems.map((i, n) => (
              <article key={i.id} data-cat={first(i, n)} className={`ed-row ${i.soldOut ? "out" : ""}`}>
                {pic(i, "h-16 w-16 shrink-0 rounded-lg object-cover")}
                <div className="min-w-0 flex-1"><h3 className="truncate text-base">{i.name}</h3><p className="truncate text-sm text-muted-foreground">{price(i)} · {byCat.get(i.categoryId)?.name}{!i.visible && " · Oculto"}</p></div>
                <button type="button" className={`ed-stock ${i.soldOut ? "out" : ""}`} aria-pressed={i.soldOut} onClick={() => stock.mutate({ ...i, soldOut: !i.soldOut })}>{i.soldOut ? <><AlertTriangle size={14} /> Agotado</> : <><CheckCircle2 size={14} /> Hay</>}</button>
                {editor && <><span className="max-sm:hidden"><VisibleToggle i={i} onChange={(v) => save.mutate({ ...i, visible: v })} /></span>
                  <button type="button" className="ed-ico" onClick={() => setEditing(i)} aria-label={`Editar ${i.name}`}><Pencil size={17} /></button>
                  <button type="button" className="ed-ico risk max-sm:hidden" onClick={() => setToRemove(i)} aria-label={`Eliminar ${i.name}`}><Trash2 size={17} /></button></>}
              </article>
            ))}
          </div>
        )}
      {editing && editor && <ItemEditor key={editing.id} item={editing} isNew={!items.some((x) => x.id === editing.id)} menu={menu} ar={ar} arMax={arMax} busy={save.isPending} onClose={() => setEditing(null)}
        onSave={(i) => save.mutate(i, { onSuccess: () => { toast.success("Plato guardado"); setEditing(null); } })} />}
      {ai && <AiDialog onClose={() => setAi(false)} onChanged={refresh} />}
      {cats && <CategoriesDialog menu={menu} onClose={() => setCats(false)} onChanged={refresh} />}
      <ConfirmDialog open={!!toRemove} title="¿Eliminar este plato?" text={toRemove ? `"${toRemove.name}" dejará de aparecer en la carta. Las ventas ya hechas se conservan.` : ""} onCancel={() => setToRemove(null)} onConfirm={() => { if (toRemove) del.mutate(toRemove); setToRemove(null); }} />
    </section>
  );
}
