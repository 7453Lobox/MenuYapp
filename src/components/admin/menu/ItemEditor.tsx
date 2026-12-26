import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Box, ChevronDown, ImageUp, Languages, ListChecks, X, Sparkles } from "lucide-react";
import { MoneyInput } from "@/components/admin/MoneyInput";
import { readPhoto } from "@/components/admin/readImage";
import { ModelStage } from "@/components/site/ArViewer";
import { itemSchema, sizeGroup, type AdminCategory, type AdminItem, type AdminMenu, type Model3d } from "@/lib/menu";
import { LANGS, LANG_NAME } from "@/i18n/langs";
import { useServerFn } from "@tanstack/react-start";
import { useSignInOptions } from "@/components/admin/LoginForm";
import { aiMenu } from "@/lib/ai";
import { useTenant } from "@/lib/site-context";
import { currentSlug, TENANT_HEADER } from "@/lib/tenant";
import { OptionsEditor } from "./OptionsEditor";

function Fold({ icon, title, note, children, open }: { icon: ReactNode; title: string; note: string; children: ReactNode; open?: boolean }) {
  return <details className="ed-fold" open={open}><summary>{icon}<span><b>{title}</b><small>{note}</small></span><ChevronDown size={17} /></summary><div>{children}</div></details>;
}
const MB = 1024 * 1024;
const VIEW = { loading: "Cargando el modelo…", failed: "No se pudo mostrar. Revisa que sea un archivo .glb válido.", ar: "Ver en mi mesa", hint: "Arrastra para girarlo", phone: "En el celular se ve sobre la mesa" };

function ModelField({ value, name, onChange }: { value: Model3d | undefined; name: string; onChange: (m: Model3d | undefined) => void }) {
  const [busy, setBusy] = useState("");
  const send = async (file: File | undefined, kind: "glb" | "usdz") => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(`.${kind}`)) { toast.error(`Elige un archivo .${kind}`); return; }
    if (file.size > 25 * MB) { toast.error("El modelo supera 25 MB. Pídenos que lo optimicemos."); return; }
    setBusy(kind);
    try {
      const r = await fetch("/api/model", { method: "POST", body: file, headers: { "content-type": "application/octet-stream", "x-model": kind, [TENANT_HEADER]: currentSlug() ?? "" } });
      const d = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!r.ok || !d.url) throw new Error(d.error ?? "No se pudo subir el modelo");
      onChange(kind === "glb" ? { ...value, glb: d.url } : { ...value!, usdz: d.url });
      toast.success("Modelo subido");
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo subir el modelo"); } finally { setBusy(""); }
  };
  const field = (kind: "glb" | "usdz", label: string) => <label className="btn-ghost sm cursor-pointer">{busy === kind ? "Subiendo…" : label}<input type="file" className="sr-only" accept={`.${kind}`} disabled={!!busy || (kind === "usdz" && !value?.glb)} onChange={(e) => { void send(e.target.files?.[0], kind); e.target.value = ""; }} /></label>;
  return (
    <div className="grid gap-3">
      {value?.glb && <ModelStage key={value.glb} model={value} name={name} texts={VIEW} className="ed-model" />}
      <div className="flex flex-wrap gap-2">
        {field("glb", value?.glb ? "Cambiar modelo .glb" : "Subir modelo .glb")}
        {value?.glb && field("usdz", value.usdz ? "Cambiar .usdz" : "Agregar .usdz (iPhone)")}
        {value && <button type="button" className="btn-ghost sm" onClick={() => onChange(undefined)}>Quitar</button>}
      </div>
      <p className="ed-help">El .glb se ve en todos los celulares. Con el .usdz, los iPhone lo abren más rápido sobre la mesa. ¿No tienes el modelo? Nosotros lo creamos con tus fotos.</p>
    </div>
  );
}

/** Dish editor: basics first; sizes, 3D and other languages fold away. */
export function ItemEditor({ item, isNew, menu, ar, arMax, busy, onClose, onSave }: { item: AdminItem; isNew: boolean; menu: AdminMenu; ar: boolean; arMax: number; busy: boolean; onClose: () => void; onSave: (i: AdminItem) => void }) {
  const [f, setF] = useState(item);
  const [reading, setReading] = useState(false);
  const hasAi = !!useSignInOptions().data?.ai, writeAi = useServerFn(aiMenu), [writing, setWriting] = useState(false);
  const describe = async () => { setWriting(true); try { const r = await writeAi({ data: { action: "describe", name: f.name, notes: f.desc ?? "" } }); if ("desc" in r && r.desc) set("desc", r.desc); } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo escribir"); } finally { setWriting(false); } };
  const base = useTenant().lang, size = sizeGroup(f);
  const set = <K extends keyof AdminItem>(k: K, v: AdminItem[K]) => setF((p) => ({ ...p, [k]: v }));
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", esc);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", esc); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const photo = async (file?: File) => { if (!file) return; setReading(true); try { set("img", await readPhoto(file, 1200)); } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo leer la foto"); } finally { setReading(false); } };
  const lang = (l: string, k: "name" | "desc", v: string) => setF((p) => {
    const now = { ...p.i18n?.[l], [k]: v || undefined }, all = { ...p.i18n, [l]: now };
    return { ...p, i18n: Object.fromEntries(Object.entries(all).filter(([, x]) => x.name || x.desc)) as AdminItem["i18n"] };
  });
  const others = menu.items.filter((i) => i.model && i.id !== f.id).length, used = others + (f.model ? 1 : 0), full = !f.model && others >= arMax;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries({ ...f, desc: f.desc?.trim() || undefined, tag: f.tag?.trim() || undefined, serves: f.serves?.trim() || undefined, i18n: f.i18n && Object.keys(f.i18n).length ? f.i18n : undefined }).filter(([, v]) => v !== undefined));
    const r = itemSchema.safeParse(clean);
    if (!r.success) { toast.error(r.error.issues[0]?.message ?? "Revisa los datos"); return; }
    // With sizes, the dish keeps the lowest price as reference.
    const s = sizeGroup(r.data as AdminItem);
    onSave({ ...(r.data as AdminItem), price: s ? Math.min(...s.choices.map((c) => c.price)) : r.data.price });
  };
  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <form className="sheet ed-sheet" role="dialog" aria-modal="true" aria-label={isNew ? "Agregar plato" : "Editar plato"} onClick={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
        <button type="button" className="sheet-x" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        <div className="sheet-body grid gap-4">
          <h3 className="sheet-title">{isNew ? "Agregar plato" : "Editar plato"}</h3>
          <div className="ed-photo">
            {f.img ? <img src={f.img} alt="Foto del plato" /> : <span><ImageUp size={26} /><small>Un plato con foto se antoja más</small></span>}
            <div>
              <label className="btn-ghost sm cursor-pointer">{reading ? "Procesando…" : f.img ? "Cambiar foto" : "Subir foto"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={reading} onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ""; }} /></label>
              {f.img && <button type="button" className="btn-ghost sm" onClick={() => set("img", undefined)}>Quitar</button>}
            </div>
          </div>
          <label className="block text-sm">Nombre<input className="adm-field mt-1" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} autoFocus={isNew} /></label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm">Categoría<select className="adm-field mt-1" value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>{menu.categories.map((c: AdminCategory) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            {!size && <>
              <label className="block text-sm">Precio<MoneyInput className="mt-1" value={f.price || null} onChange={(n) => set("price", n ?? 0)} placeholder="0" /></label>
              <label className="block text-sm">Costo de insumos<MoneyInput className="mt-1" value={f.cost} onChange={(n) => set("cost", n ?? undefined)} placeholder="Opcional" /></label>
            </>}
            {size && <p className="ed-help sm:col-span-2 self-end">El precio y el costo van en cada tamaño.</p>}
          </div>
          <label className="block text-sm">Descripción<textarea className="adm-field mt-1" rows={2} value={f.desc ?? ""} onChange={(e) => set("desc", e.target.value)} maxLength={400} placeholder="Ingredientes y cómo se prepara" /></label>
          {hasAi && <button type="button" className="ed-add justify-self-start" disabled={writing} onClick={() => void describe()}><Sparkles size={16} /> {writing ? "Escribiendo…" : "Mejorar la descripción"}</button>}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">Etiqueta<input className="adm-field mt-1" placeholder="Nuevo, Picante…" maxLength={30} value={f.tag ?? ""} onChange={(e) => set("tag", e.target.value)} /></label>
            <label className="block text-sm">Porción<input className="adm-field mt-1" placeholder="2 personas" maxLength={30} value={f.serves ?? ""} onChange={(e) => set("serves", e.target.value)} /></label>
          </div>
          <Fold icon={<ListChecks size={19} />} title="Tamaños, acompañantes y extras" note={f.options.length ? f.options.map((g) => g.name || "Sin nombre").join(" · ") : "Lo que el cliente elige al pedir"} open={f.options.length > 0}>
            <OptionsEditor value={f.options} onChange={(o) => set("options", o)} price={f.price} copyFrom={menu.items.filter((i) => i.options.length && i.id !== f.id)} />
          </Fold>
          <Fold icon={<Box size={19} />} title="Plato en 3D y realidad aumentada" note={f.model ? "Modelo listo" : ar ? "Tu cliente lo ve sobre su mesa" : "Módulo adicional"}>
            {ar || f.model ? <>{ar && <p className="ed-help">{used} de {arMax} platos en 3D usados.{full && " Quita el modelo de otro plato o escríbenos para ampliarlo."}</p>}{!full && <ModelField value={f.model} name={f.name} onChange={(m) => set("model", m)} />}</> : <p className="ed-help">Actívalo en Suscripción: tus clientes giran el plato y lo ven sobre su mesa antes de pedir, sin instalar nada.</p>}
          </Fold>
          <Fold icon={<Languages size={19} />} title="Otros idiomas" note={f.i18n && Object.keys(f.i18n).length ? Object.keys(f.i18n).map((l) => l.toUpperCase()).join(" · ") : "Para turistas: inglés, portugués, francés…"}>
            <div className="grid gap-4">
              {LANGS.filter((l) => l !== base).map((l) => (
                <div key={l} className="grid gap-2"><b className="text-sm">{LANG_NAME[l]}</b>
                  <input className="adm-field" aria-label={`Nombre en ${LANG_NAME[l]}`} placeholder={f.name || "Nombre"} maxLength={80} value={f.i18n?.[l]?.name ?? ""} onChange={(e) => lang(l, "name", e.target.value)} />
                  <textarea className="adm-field" aria-label={`Descripción en ${LANG_NAME[l]}`} placeholder={f.desc || "Descripción"} rows={2} maxLength={400} value={f.i18n?.[l]?.desc ?? ""} onChange={(e) => lang(l, "desc", e.target.value)} />
                </div>
              ))}
            </div>
          </Fold>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.visible} onChange={(e) => set("visible", e.target.checked)} /> Mostrar en la carta</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.soldOut} onChange={(e) => set("soldOut", e.target.checked)} /> Agotado</label>
          </div>
          <div className="ed-foot"><button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button><button className="btn-fire grow justify-center" disabled={busy || reading}>{busy ? "Guardando…" : "Guardar"}</button></div>
        </div>
      </form>
    </div>
  );
}
