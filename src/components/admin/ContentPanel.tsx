import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Check, Hash, Image as ImageIcon, ImageUp, LayoutTemplate, ListOrdered, Search, Star, Type } from "lucide-react";
import { useAdminMenu } from "@/components/admin/menu/MenuPanel";
import { move } from "@/components/admin/menu/OptionsEditor";
import { POS_SETTINGS_KEY } from "@/components/admin/pos/shared";
import { readPhoto } from "@/components/admin/readImage";
import { useBrand } from "@/lib/brand-context";
import { fillText, normalizeContent, PHOTO_SLOTS, PREFIX, SECTION_INFO, TEXT_KEYS, TEXT_MAX, type PhotoSlot, type SiteContent, type TextKey } from "@/lib/content";
import { orderCode } from "@/lib/pos";
import { siteAddress } from "@/lib/seo";
import { DEFAULT_SITE, siteQuery } from "@/lib/site-context";
import { contentAdmin } from "@/lib/site.functions";
import { template, TEMPLATES, type TemplateId } from "@/templates/registry";

type Field = { k: TextKey; label: string; long?: boolean; help?: string };
const BLOCKS: { title: string; fields: Field[] }[] = [
  { title: "Portada", fields: [{ k: "heroLead", label: "Texto de presentación", long: true, help: "El título grande es el eslogan y se cambia en Marca." }, { k: "marquee", label: "Cinta animada", long: true, help: "Frases separadas por comas." }] },
  { title: "Tres pasos", fields: [
    { k: "stepsEyebrow", label: "Antetítulo" }, { k: "stepsTitle", label: "Título" },
    { k: "step1Title", label: "Paso 1" }, { k: "step1Text", label: "Paso 1 · texto" }, { k: "step2Title", label: "Paso 2" }, { k: "step2Text", label: "Paso 2 · texto" }, { k: "step3Title", label: "Paso 3" }, { k: "step3Text", label: "Paso 3 · texto" },
  ] },
  { title: "Foto que crece", fields: [{ k: "expandEyebrow", label: "Antetítulo" }, { k: "expandButton", label: "Botón" }, { k: "expandTitle", label: "Título", long: true }, { k: "expandText", label: "Texto", long: true }] },
  { title: "Títulos de las demás secciones", fields: [{ k: "featEyebrow", label: "Platos estrella · antetítulo" }, { k: "featTitle", label: "Platos estrella · título" }, { k: "comboEyebrow", label: "Combos · antetítulo" }, { k: "comboTitle", label: "Combos · título" }, { k: "visitEyebrow", label: "Visítanos · antetítulo" }, { k: "visitTitle", label: "Visítanos · título" }] },
];
const SEO: Field[] = [{ k: "seoTitle", label: "Inicio · título", help: "{titulo} usa el nombre, la especialidad y la ciudad de Marca." }, { k: "seoText", label: "Inicio · descripción", long: true }, { k: "seoMenuTitle", label: "Carta · título" }, { k: "seoMenuText", label: "Carta · descripción", long: true }];
const PHOTO_LABEL: Record<PhotoSlot, string> = { hero: "Portada", hero2: "Portada · segunda foto", step1: "Paso 1", step2: "Paso 2", step3: "Paso 3", expand: "Foto que crece", facade: "Tu local" };
type Draft = Pick<SiteContent, "texts" | "photos" | "sections" | "featured" | "combos" | "prefix"> & { template: TemplateId };

/** «Mi página»: template, sections, texts, photos and how it looks in Google. */
export function ContentPanel() {
  const qc = useQueryClient(), router = useRouter(), brand = useBrand(), menu = useAdminMenu().data;
  const call = useServerFn(contentAdmin);
  const site = useQuery(siteQuery).data ?? DEFAULT_SITE, { tenant } = site;
  const saved = useMemo(() => { const { texts, photos, sections, featured, combos, prefix } = site.content; return JSON.stringify({ texts, photos, sections, featured, combos, prefix, template: template(tenant.template).id } satisfies Draft); }, [site, tenant.template]);
  const [d, setD] = useState<Draft>(() => JSON.parse(saved) as Draft);
  useEffect(() => { setD(JSON.parse(saved) as Draft); }, [saved]);
  const base = useMemo(() => normalizeContent(null, d.template), [d.template]);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  /** Texts and photos the restaurant did not write follow the template. */
  const pickTemplate = (id: TemplateId) => setD((x) => {
    const old = normalizeContent(null, x.template), next = normalizeContent(null, id);
    return { ...x, template: id,
      texts: Object.fromEntries(TEXT_KEYS.map((k) => [k, x.texts[k] === old.texts[k] ? next.texts[k] : x.texts[k]])) as Draft["texts"],
      photos: Object.fromEntries(PHOTO_SLOTS.map((s) => [s, x.photos[s] === old.photos[s] ? next.photos[s] : x.photos[s]])) as Draft["photos"] };
  });
  const fail = (e: unknown) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); };
  const save = useMutation({
    mutationFn: () => call({ data: { ...d, prefix: d.prefix.trim().toUpperCase(), photos: Object.fromEntries(PHOTO_SLOTS.map((s) => [s, d.photos[s] === base.photos[s] ? null : d.photos[s]])) } }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: siteQuery.queryKey }); void qc.invalidateQueries({ queryKey: POS_SETTINGS_KEY }); toast.success("Página guardada"); await router.invalidate(); }, onError: fail,
  });
  const prefix = d.prefix.trim().toUpperCase(), bad = !PREFIX.test(prefix), changed = JSON.stringify(d) !== saved;
  const pick = async (slot: PhotoSlot, f?: File) => { if (!f) return; try { const p = await readPhoto(f, 1600); setD((x) => ({ ...x, photos: { ...x.photos, [slot]: p } })); } catch (e) { fail(e); } };
  const text = (k: TextKey, v: string) => setD((x) => ({ ...x, texts: { ...x.texts, [k]: v } }));
  const field = ({ k, label, long, help }: Field) => (
    <label key={k} className="sa-field" style={long ? { gridColumn: "1 / -1" } : undefined}>
      <span className="flex items-center justify-between gap-2">{label}{d.texts[k] !== base.texts[k] && <button type="button" className="text-xs underline" onClick={(e) => { e.preventDefault(); text(k, base.texts[k]); }}>Original</button>}</span>
      {long ? <textarea className="adm-field" rows={2} maxLength={TEXT_MAX} value={d.texts[k]} onChange={(e) => text(k, e.target.value)} /> : <input className="adm-field" maxLength={120} value={d.texts[k]} onChange={(e) => text(k, e.target.value)} />}
      {help && <small>{help}</small>}
    </label>
  );
  const dishes = menu?.items.filter((i) => i.visible) ?? [];
  return (
    <>
      <article className="sa-card">
        <h3><LayoutTemplate size={19} /> Tipo de negocio</h3>
        <p className="text-sm text-muted-foreground">Define los textos y las fotos de ejemplo de su página, y la plantilla de partida. Los colores, las letras y la forma del menú se cambian en <a className="underline" href={`/panel/${tenant.slug}/editor`}>el editor de diseño</a>.</p>
        <div className="ct-tpls">
          {TEMPLATES.map((t) => (
            <button key={t.id} type="button" className={d.template === t.id ? "on" : ""} aria-pressed={d.template === t.id} onClick={() => pickTemplate(t.id)}>
              <span className="ct-tpl-pic"><img src={t.photos.hero} alt="" loading="lazy" />{d.template === t.id && <i><Check size={15} /></i>}</span>
              <b>{t.name}</b><small>{t.tagline}</small>
              <span className="ct-dots">{[t.vars.bg, t.vars.primary, t.vars.accent, t.vars.ink].map((c, n) => <i key={n} style={{ background: c }} />)}</span>
            </button>
          ))}
        </div>
        {(brand.primary || brand.accent) && <p className="text-xs text-muted-foreground">Usas colores propios. Para ver los de la plantilla, bórralos en Marca.</p>}
      </article>

      <article className="sa-card">
        <h3><ListOrdered size={19} /> Secciones de tu página</h3>
        <p className="text-sm text-muted-foreground">Ordena y enciende solo lo que quieras mostrar.</p>
        <ul className="grid gap-2">
          {d.sections.map((s, i) => (
            <li key={s.id} className="ed-cat">
              <button type="button" role="switch" aria-checked={s.on} aria-label={SECTION_INFO[s.id].name} onClick={() => set({ sections: d.sections.map((x) => (x.id === s.id ? { ...x, on: !x.on } : x)) })}><span className={`adm-switch ${s.on ? "on" : ""}`} /></button>
              <div className="min-w-0 flex-1"><b>{SECTION_INFO[s.id].name}</b><small>{SECTION_INFO[s.id].help}</small></div>
              <button type="button" className="ed-ico" aria-label={`Subir ${SECTION_INFO[s.id].name}`} disabled={!i} onClick={() => set({ sections: move(d.sections, i, -1) })}><ArrowUp size={16} /></button>
              <button type="button" className="ed-ico" aria-label={`Bajar ${SECTION_INFO[s.id].name}`} disabled={i === d.sections.length - 1} onClick={() => set({ sections: move(d.sections, i, 1) })}><ArrowDown size={16} /></button>
            </li>
          ))}
        </ul>
      </article>

      <article className="sa-card">
        <h3><Star size={19} /> Lo que quieres vender más</h3>
        <p className="text-sm text-muted-foreground">Elige hasta 12 platos estrella, en el orden en que quieres mostrarlos. Sin elegir, salen los primeros con foto.</p>
        <div className="flex flex-wrap gap-2">
          {d.featured.map((id, n) => { const i = dishes.find((x) => x.id === id); return i && <button key={id} type="button" className="ct-chip" onClick={() => set({ featured: d.featured.filter((x) => x !== id) })}>{n + 1}. {i.name} ×</button>; })}
        </div>
        <div className="sa-grid">
          <label className="sa-field"><span>Agregar plato estrella</span>
            <select className="adm-field" value="" disabled={d.featured.length >= 12} onChange={(e) => { if (e.target.value) set({ featured: [...d.featured, e.target.value] }); }}>
              <option value="">Elige un plato…</option>{dishes.filter((i) => !d.featured.includes(i.id)).map((i) => <option key={i.id} value={i.id}>{i.name}{i.img ? "" : " (sin foto)"}</option>)}
            </select>
          </label>
          <label className="sa-field"><span>Categoría de la sección «Combos»</span>
            <select className="adm-field" value={d.combos} onChange={(e) => set({ combos: e.target.value })}><option value="">Ninguna</option>{menu?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
        </div>
      </article>

      <article className="sa-card">
        <h3><ImageIcon size={19} /> Fotos</h3>
        <div className="ct-photos">
          {PHOTO_SLOTS.map((s) => (
            <div key={s} className="ct-photo"><img src={d.photos[s]} alt={PHOTO_LABEL[s]} loading="lazy" /><b>{PHOTO_LABEL[s]}</b>
              <div className="flex flex-wrap gap-2">
                <label className="btn-ghost sm cursor-pointer"><ImageUp size={15} /> Cambiar<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" aria-label={`Cambiar foto: ${PHOTO_LABEL[s]}`} onChange={(e) => { void pick(s, e.target.files?.[0]); e.target.value = ""; }} /></label>
                {d.photos[s] !== base.photos[s] && <button type="button" className="btn-ghost sm" onClick={() => set({ photos: { ...d.photos, [s]: base.photos[s] } })}>Original</button>}
              </div>
            </div>
          ))}
        </div>
      </article>

      <article className="sa-card">
        <h3><Type size={19} /> Textos</h3>
        <p className="text-sm text-muted-foreground">Puedes usar {"{nombre}"}, {"{ciudad}"}, {"{direccion}"} y {"{telefono}"}. **Así** queda en negrita y *así* resaltado. Un campo vacío vuelve al texto de la plantilla.</p>
        {BLOCKS.map((b) => <div key={b.title} className="grid gap-2"><p className="sa-label !mb-0 mt-2">{b.title}</p><div className="sa-grid">{b.fields.map(field)}</div></div>)}
      </article>

      <article className="sa-card">
        <h3><Search size={19} /> Cómo apareces en Google</h3>
        <div className="sa-grid">{SEO.map(field)}</div>
        <div className="rounded-xl border bg-card p-4" aria-label="Vista previa en Google">
          <p className="text-xs text-muted-foreground">{siteAddress(tenant.slug)}</p>
          <p className="text-lg text-[var(--link)]">{fillText(d.texts.seoTitle || base.texts.seoTitle, brand)}</p>
          <p className="text-sm text-muted-foreground">{fillText(d.texts.seoText || base.texts.seoText, brand)}</p>
        </div>
      </article>

      <article className="sa-card">
        <h3><Hash size={19} /> Número de los pedidos</h3>
        <label className="sa-field max-w-xs"><span>Prefijo</span><input className="adm-field uppercase" maxLength={4} value={d.prefix} onChange={(e) => set({ prefix: e.target.value })} /><small>{bad ? "De 1 a 4 letras, sin tildes ni números." : `Así se verán: ${orderCode(142, prefix)}. Los pedidos anteriores se siguen encontrando.`}</small></label>
      </article>

      <div className="sa-save"><div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-fire sm" disabled={!changed || bad || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : "Guardar mi página"}</button>
        {changed && <button type="button" className="btn-ghost sm" disabled={save.isPending} onClick={() => setD(JSON.parse(saved) as Draft)}>Descartar cambios</button>}
        <a className="btn-ghost sm" href={`/r/${tenant.slug}`} target="_blank" rel="noopener noreferrer">Ver mi página</a>
      </div></div>
    </>
  );
}
