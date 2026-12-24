import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Globe, Hash, Image as ImageIcon, ImageUp, RotateCcw, Search, Type } from "lucide-react";
import fotoFuego from "@/assets/photos/paso-01-fuego.webp";
import fotoQueso from "@/assets/photos/queso.webp";
import fotoCombo from "@/assets/photos/combo.webp";
import fotoBowl from "@/assets/photos/lomito.webp";
import fotoFachada from "@/assets/photos/fachada.webp";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { POS_SETTINGS_KEY } from "@/components/admin/pos/shared";
import { readPhoto } from "@/components/admin/readImage";
import { useBrand } from "@/lib/brand-context";
import { cleanDomain, CONTENT_TEXTS, DEFAULT_CONTENT, DOMAIN, fillText, PHOTO_SLOTS, photoUrl, PREFIX, TEXT_KEYS, TEXT_MAX, type PhotoSlot, type SiteContent, type TextKey } from "@/lib/content";
import { orderCode } from "@/lib/pos";
import { DEFAULT_SITE, siteQuery } from "@/lib/site-context";
import { contentAdmin } from "@/lib/site.functions";

type Field = { k: TextKey; label: string; long?: boolean; help?: string };
const BLOCKS: { title: string; fields: Field[] }[] = [
  { title: "Portada", fields: [
    { k: "heroLead", label: "Texto de presentación", long: true, help: "El título grande es el eslogan y se cambia en Marca." },
    { k: "stat1Title", label: "Dato 1" }, { k: "stat1Text", label: "Dato 1 · texto" }, { k: "stat3Title", label: "Dato 3" }, { k: "stat3Text", label: "Dato 3 · texto" },
    { k: "badgeTop", label: "Insignia · arriba" }, { k: "badgeMain", label: "Insignia · precio" }, { k: "badgeBottom", label: "Insignia · abajo" },
    { k: "plateWords", label: "Palabras alrededor del plato", long: true, help: "Separadas por comas." }, { k: "marquee", label: "Cinta en movimiento", long: true, help: "Separadas por comas." },
  ] },
  { title: "Tres pasos", fields: [
    { k: "stepsEyebrow", label: "Antetítulo" }, { k: "stepsTitle", label: "Título", long: true },
    { k: "step1Title", label: "Paso 1" }, { k: "step1Text", label: "Paso 1 · texto", long: true }, { k: "step2Title", label: "Paso 2" }, { k: "step2Text", label: "Paso 2 · texto", long: true }, { k: "step3Title", label: "Paso 3" }, { k: "step3Text", label: "Paso 3 · texto", long: true },
  ] },
  { title: "Foto grande", fields: [{ k: "expandEyebrow", label: "Antetítulo" }, { k: "expandButton", label: "Botón" }, { k: "expandTitle", label: "Título", long: true }, { k: "expandText", label: "Texto", long: true }] },
  { title: "Títulos de las demás secciones", fields: [
    { k: "railEyebrow", label: "Arroces · antetítulo" }, { k: "railTitle", label: "Arroces · título" }, { k: "execEyebrow", label: "Ejecutivos · antetítulo" }, { k: "execTitle", label: "Ejecutivos · título" }, { k: "visitEyebrow", label: "Ubicación · antetítulo" }, { k: "visitTitle", label: "Ubicación · título" },
  ] },
];
const SEO: Field[] = [{ k: "seoTitle", label: "Inicio · título", help: "{titulo} usa el nombre, la especialidad y la ciudad de Marca." }, { k: "seoText", label: "Inicio · descripción", long: true }, { k: "seoMenuTitle", label: "Carta · título" }, { k: "seoMenuText", label: "Carta · descripción", long: true }];
const PHOTOS: Record<PhotoSlot, { label: string; src: string }> = {
  hero: { label: "Plato de la portada", src: fotoQueso }, step1: { label: "Paso 1", src: fotoFuego }, step2: { label: "Paso 2", src: fotoCombo },
  step3: { label: "Paso 3", src: fotoQueso }, expand: { label: "Foto grande", src: fotoBowl }, facade: { label: "Fachada", src: fotoFachada },
};
type Photos = Partial<Record<PhotoSlot, string | null>>;
type Draft = Pick<SiteContent, "texts" | "domain" | "prefix">;

/** SuperAdmin: landing texts and photos, Google description, domain and order prefix. */
export function ContentPanel() {
  const qc = useQueryClient(), router = useRouter(), brand = useBrand();
  const call = useServerFn(contentAdmin);
  const content = (useQuery(siteQuery).data ?? DEFAULT_SITE).content;
  const saved = JSON.stringify(content);
  const [d, setD] = useState<Draft>(content);
  const [photos, setPhotos] = useState<Photos>({});
  const [ask, setAsk] = useState<"save" | "reset" | null>(null);
  useEffect(() => { const { texts, domain, prefix } = JSON.parse(saved) as SiteContent; setD({ texts, domain, prefix }); setPhotos({}); }, [saved]);
  const done = async (c: SiteContent, msg: string) => {
    qc.setQueryData(siteQuery.queryKey, (s) => ({ ...(s ?? DEFAULT_SITE), content: c }));
    void qc.invalidateQueries({ queryKey: POS_SETTINGS_KEY });
    toast.success(msg);
    await router.invalidate();
  };
  const fail = (e: unknown) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); };
  const save = useMutation({ mutationFn: () => call({ data: { action: "save", ...d, photos } }), onSuccess: (c) => done(c, "Contenido guardado"), onError: fail });
  const reset = useMutation({ mutationFn: () => call({ data: { action: "reset" } }), onSuccess: (c) => done(c, "Se restauró el contenido original"), onError: fail });
  const busy = save.isPending || reset.isPending;
  const domain = cleanDomain(d.domain), prefix = d.prefix.trim().toUpperCase();
  const bad = !DOMAIN.test(domain) ? "El dominio no es válido. Ejemplo: mirestaurante.com" : !PREFIX.test(prefix) ? "El prefijo debe tener de 1 a 4 letras, sin tildes ni números." : "";
  const changed = TEXT_KEYS.some((k) => (d.texts[k].trim() || CONTENT_TEXTS[k]) !== content.texts[k]) || domain !== content.domain || prefix !== content.prefix || Object.keys(photos).length > 0;
  const sensitive = domain !== content.domain || prefix !== content.prefix;

  const pick = async (slot: PhotoSlot, f?: File) => { if (!f) return; try { const p = await readPhoto(f); setPhotos((x) => ({ ...x, [slot]: p })); } catch (e) { fail(e); } };
  const field = ({ k, label, long, help }: Field) => (
    <label key={k} className="sa-field" style={long ? { gridColumn: "1 / -1" } : undefined}>
      <span className="flex items-center justify-between gap-2">{label}
        {d.texts[k] !== CONTENT_TEXTS[k] && <button type="button" className="text-xs underline" onClick={(e) => { e.preventDefault(); setD((x) => ({ ...x, texts: { ...x.texts, [k]: CONTENT_TEXTS[k] } })); }}>Original</button>}
      </span>
      {long ? <textarea className="adm-field" rows={2} maxLength={TEXT_MAX} value={d.texts[k]} onChange={(e) => setD((x) => ({ ...x, texts: { ...x.texts, [k]: e.target.value } }))} />
        : <input className="adm-field" maxLength={120} value={d.texts[k]} onChange={(e) => setD((x) => ({ ...x, texts: { ...x.texts, [k]: e.target.value } }))} />}
      {help && <small>{help}</small>}
    </label>
  );

  return (
    <>
      <article className="sa-card">
        <h3><Type size={19} /> Textos de la landing</h3>
        <p className="text-sm text-muted-foreground">Puedes usar {"{nombre}"}, {"{ciudad}"}, {"{direccion}"} y {"{telefono}"}: se llenan con los datos de Marca. **Así** queda en negrita y *así* resaltado. Un campo vacío vuelve al texto original. Los platos y sus precios se cambian en «Editar menú».</p>
        {BLOCKS.map((b) => <div key={b.title} className="grid gap-2"><p className="sa-label !mb-0 mt-2">{b.title}</p><div className="sa-grid">{b.fields.map(field)}</div></div>)}
      </article>

      <article className="sa-card">
        <h3><ImageIcon size={19} /> Fotos de la landing</h3>
        <div className="ct-photos">
          {PHOTO_SLOTS.map((s) => {
            const p = photos[s], own = p !== null && (!!p || !!content.photos[s]);
            return (
              <div key={s} className="ct-photo">
                <img src={p ?? (p === null ? PHOTOS[s].src : photoUrl(content, s, PHOTOS[s].src))} alt={PHOTOS[s].label} />
                <b>{PHOTOS[s].label}</b>
                <div className="flex flex-wrap gap-2">
                  <label className="btn-ghost sm cursor-pointer"><ImageUp size={15} /> Cambiar<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" aria-label={`Cambiar foto: ${PHOTOS[s].label}`} onChange={(e) => { void pick(s, e.target.files?.[0]); e.target.value = ""; }} /></label>
                  {own && <button type="button" className="btn-ghost sm" onClick={() => setPhotos((x) => { const y = { ...x }; if (content.photos[s]) y[s] = null; else delete y[s]; return y; })}>Original</button>}
                </div>
              </div>
            );
          })}
        </div>
      </article>

      <article className="sa-card">
        <h3><Search size={19} /> Cómo aparece en Google</h3>
        <div className="sa-grid">{SEO.map(field)}</div>
        <div className="rounded-xl border bg-card p-4" aria-label="Vista previa en Google">
          <p className="text-xs text-muted-foreground">https://{domain}</p>
          <p className="font-semibold">{fillText(d.texts.seoTitle || CONTENT_TEXTS.seoTitle, brand)}</p>
          <p className="text-sm text-muted-foreground">{fillText(d.texts.seoText || CONTENT_TEXTS.seoText, brand)}</p>
        </div>
      </article>

      <article className="sa-card">
        <h3><Globe size={19} /> Dominio y prefijo de los pedidos</h3>
        <div className="sa-grid">
          <label className="sa-field"><span>Dominio</span>
            <input className="adm-field" maxLength={120} autoCapitalize="off" spellCheck={false} value={d.domain} onChange={(e) => setD((x) => ({ ...x, domain: e.target.value }))} onBlur={() => setD((x) => ({ ...x, domain: cleanDomain(x.domain) }))} />
            <small>Se usa en Google y en los códigos QR. El dominio debe funcionar antes: DNS, certificado y APP_ORIGIN se configuran en el servidor.</small>
          </label>
          <label className="sa-field"><span>Prefijo de los pedidos</span>
            <input className="adm-field" maxLength={4} autoCapitalize="characters" value={d.prefix} onChange={(e) => setD((x) => ({ ...x, prefix: e.target.value.toUpperCase() }))} />
            <small className="flex items-center gap-1"><Hash size={12} />{orderCode(142, prefix || DEFAULT_CONTENT.prefix)} · Solo cambia en los pedidos nuevos. El de los comprobantes está en «Ajustes de caja».</small>
          </label>
        </div>
      </article>

      <div className="sa-save">
        {bad && <p className="text-sm text-destructive">{bad}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-fire sm" disabled={!changed || !!bad || busy} onClick={() => (sensitive ? setAsk("save") : save.mutate())}>{save.isPending ? "Guardando…" : "Guardar contenido"}</button>
          {changed && <button className="btn-ghost sm" disabled={busy} onClick={() => { setD({ texts: content.texts, domain: content.domain, prefix: content.prefix }); setPhotos({}); }}>Descartar cambios</button>}
          <button className="btn-ghost sm" disabled={busy} onClick={() => setAsk("reset")}><RotateCcw size={14} /> Restaurar todo</button>
        </div>
      </div>
      <ConfirmDialog open={ask === "save"} title="¿Aplicar estos cambios?" confirmLabel="Aplicar"
        text={[domain !== content.domain && `Los QR nuevos y Google usarán ${domain}. Los QR ya impresos siguen llevando a ${content.domain}: mantén ese dominio activo o con redirección.`, prefix !== content.prefix && `Los pedidos nuevos empezarán por ${prefix}-. Los anteriores conservan su código.`].filter(Boolean).join(" ")}
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); save.mutate(); }} />
      <ConfirmDialog open={ask === "reset"} title="¿Restaurar todo el contenido?" confirmLabel="Restaurar" text={`Vuelven los textos y las fotos originales, el dominio ${DEFAULT_CONTENT.domain} y el prefijo ${DEFAULT_CONTENT.prefix}. Las fotos subidas se borran.`}
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); reset.mutate(); }} />
    </>
  );
}
