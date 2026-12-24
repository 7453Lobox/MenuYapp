import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ImageUp, Plus, Trash2, X } from "lucide-react";
import { readPhoto } from "@/components/admin/readImage";
import { deleteCategory, saveCategory, sortMenu } from "@/lib/app-client";
import { LANGS, LANG_NAME } from "@/i18n/langs";
import type { AdminCategory, AdminMenu } from "@/lib/menu";
import { useTenant } from "@/lib/site-context";
import { uid } from "@/lib/uid";
import { move } from "./OptionsEditor";

/** Categories of the menu: order, name, banner photo and translations. */
export function CategoriesDialog({ menu, onClose, onChanged }: { menu: AdminMenu; onClose: () => void; onChanged: () => void }) {
  const [edit, setEdit] = useState<AdminCategory | null>(null);
  const base = useTenant().lang;
  const run = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn(), onSuccess: onChanged, onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar") });
  const count = (id: string) => menu.items.filter((i) => i.categoryId === id).length;
  const photo = async (file?: File) => { if (!file || !edit) return; try { const img = await readPhoto(file, 1600); setEdit((x) => x && { ...x, img }); } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo leer la foto"); } };
  return (
    <div className="overlay" role="presentation" onClick={onClose}>
      <section className="sheet ed-sheet" role="dialog" aria-modal="true" aria-label="Categorías" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="sheet-x" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        <div className="sheet-body grid gap-4">
          <h3 className="sheet-title">Categorías</h3>
          {edit ? (
            <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run.mutate(() => saveCategory({ ...edit, note: edit.note?.trim() || undefined }), { onSuccess: () => { toast.success("Categoría guardada"); setEdit(null); } }); }}>
              <label className="block text-sm">Nombre<input className="adm-field mt-1" autoFocus maxLength={60} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
              <label className="block text-sm">Nota corta (opcional)<input className="adm-field mt-1" maxLength={160} placeholder="Servidos con ensalada" value={edit.note ?? ""} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></label>
              <div className="ed-photo">
                {edit.img ? <img src={edit.img} alt="Foto de la categoría" /> : <span><ImageUp size={26} /><small>Foto del encabezado (opcional)</small></span>}
                <div><label className="btn-ghost sm cursor-pointer">{edit.img ? "Cambiar foto" : "Subir foto"}<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ""; }} /></label>{edit.img && <button type="button" className="btn-ghost sm" onClick={() => setEdit({ ...edit, img: undefined })}>Quitar</button>}</div>
              </div>
              <details className="ed-fold"><summary><span><b>Otros idiomas</b></span></summary><div className="grid gap-2">{LANGS.filter((l) => l !== base).map((l) => <label key={l} className="block text-sm">{LANG_NAME[l]}<input className="adm-field mt-1" maxLength={80} placeholder={edit.name} value={edit.i18n?.[l]?.name ?? ""} onChange={(e) => setEdit({ ...edit, i18n: { ...edit.i18n, [l]: { ...edit.i18n?.[l], name: e.target.value } } })} /></label>)}</div></details>
              <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.visible} onChange={(e) => setEdit({ ...edit, visible: e.target.checked })} /> Mostrar en la carta</label>
              <div className="ed-foot"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Volver</button><button className="btn-fire grow justify-center" disabled={run.isPending || !edit.name.trim()}>Guardar</button></div>
            </form>
          ) : <>
            <ul className="grid gap-2">
              {menu.categories.map((c, i) => (
                <li key={c.id} className={`ed-cat ${c.visible ? "" : "opacity-60"}`}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEdit(c)}><b>{c.name}</b><small>{count(c.id)} {count(c.id) === 1 ? "plato" : "platos"}{c.visible ? "" : " · oculta"}</small></button>
                  <button type="button" className="ed-ico" aria-label={`Subir ${c.name}`} disabled={!i || run.isPending} onClick={() => run.mutate(() => sortMenu("categories", move(menu.categories, i, -1).map((x) => x.id)))}><ArrowUp size={16} /></button>
                  <button type="button" className="ed-ico" aria-label={`Bajar ${c.name}`} disabled={i === menu.categories.length - 1 || run.isPending} onClick={() => run.mutate(() => sortMenu("categories", move(menu.categories, i, 1).map((x) => x.id)))}><ArrowDown size={16} /></button>
                  <button type="button" className="ed-ico risk" aria-label={`Eliminar ${c.name}`} disabled={count(c.id) > 0 || run.isPending} title={count(c.id) ? "Mueve o elimina primero sus platos" : "Eliminar"} onClick={() => run.mutate(() => deleteCategory(c.id))}><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn-fire justify-center" onClick={() => setEdit({ id: `cat-${uid().slice(0, 8)}`, name: "", visible: true, sort: (menu.categories.at(-1)?.sort ?? 0) + 10 })}><Plus size={16} /> Agregar categoría</button>
          </>}
        </div>
      </section>
    </div>
  );
}
