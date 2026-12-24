import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, ExternalLink, FileText, RotateCcw, Scale } from "lucide-react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { LegalText } from "@/components/site/LegalText";
import { useBrand } from "@/lib/brand-context";
import { fillLegal, LEGAL_DOCS, LEGAL_MAX, LEGAL_SLUGS, LEGAL_TEXTS, legalMissing, normalizeLegal, type Legal, type LegalSlug } from "@/lib/legal";
import { getLegal, legalAdmin } from "@/lib/legal.functions";
import { today } from "@/lib/service";
import { siteQuery, useTenant } from "@/lib/site-context";
import { siteAddress } from "@/lib/seo";

const KEY = ["legal-admin"] as const;

/** «Mi página»: texts of the legal pages and whether the site shows them. The business data comes from «Marca». */
export function LegalPanel({ onBrand }: { onBrand: () => void }) {
  const qc = useQueryClient(), router = useRouter(), brand = useBrand();
  const tenant = useTenant(), domain = siteAddress(tenant.slug);
  const call = useServerFn(legalAdmin), get = useServerFn(getLegal);
  const q = useQuery({ queryKey: KEY, queryFn: () => get() });
  const [d, setD] = useState<Legal | null>(null);
  const [doc, setDoc] = useState<LegalSlug>("terminos");
  const [ask, setAsk] = useState<"off" | "reset" | null>(null);
  useEffect(() => { if (q.data) setD(q.data); }, [q.data]);
  const done = async (l: Legal, msg: string) => { qc.setQueryData(KEY, l); setD(l); toast.success(msg); await qc.invalidateQueries({ queryKey: siteQuery.queryKey }); await router.invalidate(); };
  const fail = (e: unknown) => { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); };
  const save = useMutation({ mutationFn: (legal: Legal) => call({ data: { action: "save", legal } }), onSuccess: (l) => done(l, "Información legal guardada"), onError: fail });
  const reset = useMutation({ mutationFn: () => call({ data: { action: "reset" } }), onSuccess: (l) => done(l, "Se restauraron los textos originales"), onError: fail });
  if (!d || !q.data) return <article className="sa-card"><h3><Scale size={19} /> Legal</h3><p>{q.error ? "No se pudo leer la información legal. Inténtalo de nuevo." : "Cargando…"}</p></article>;

  const busy = save.isPending || reset.isPending;
  const set = <K extends keyof Legal>(k: K, v: Legal[K]) => setD((x) => x && { ...x, [k]: v });
  const missing = legalMissing(brand);
  const changed = JSON.stringify(normalizeLegal(d)) !== JSON.stringify(q.data);
  const text = d.texts[doc] ?? LEGAL_TEXTS[doc];
  const field = (k: "coverage" | "time", label: string, max: number, placeholder: string) => (
    <label className="sa-field"><span>{label}</span><input className="adm-field" maxLength={max} placeholder={placeholder} value={d[k]} onChange={(e) => set(k, e.target.value)} /></label>
  );
  const toggle = (k: "on" | "alcohol", label: string, help: string) => (
    <div className="flex items-start gap-3">
      <button type="button" role="switch" aria-checked={d[k]} aria-label={label} onClick={() => set(k, !d[k])} className="mt-0.5 inline-flex shrink-0"><span className={`adm-switch ${d[k] ? "on" : ""}`} /></button>
      <p className="text-sm"><b>{label}</b><br /><span className="text-muted-foreground">{help}</span></p>
    </div>
  );
  return (
    <>
      <article className="sa-card">
        <h3><Scale size={19} /> Páginas legales y cookies</h3>
        {toggle("on", "Mostrar en la web", "Páginas legales en el pie, aviso de cookies y casilla de autorización antes de enviar el pedido.")}
        {toggle("alcohol", "La carta tiene bebidas alcohólicas", "Muestra en el pie la prohibición de venta a menores de edad.")}
        {d.on && missing.length > 0 && <div className="sa-warn"><AlertTriangle size={20} className="shrink-0" /><p><b>Falta por completar:</b> {missing.join(", ")}. La ley pide mostrar estos datos en una tienda en línea. Mientras falten, esas líneas no aparecen en las páginas. <button type="button" className="underline" onClick={onBrand}>Completar en Marca</button></p></div>}
      </article>

      <article className="sa-card">
        <h3><FileText size={19} /> Domicilios y vigencia</h3>
        <p className="text-sm text-muted-foreground">Los datos de la empresa, la dirección, el teléfono y el horario se toman de <button type="button" className="underline" onClick={onBrand}>Marca</button>.</p>
        <div className="sa-grid">
          {field("coverage", "Zona de domicilios", 200, "Barrios o distancia a la que llegan")}
          {field("time", "Tiempo de entrega", 100, "30 a 50 minutos")}
          <label className="sa-field"><span>Vigente desde</span><input type="date" className="adm-field" value={d.since} onChange={(e) => set("since", e.target.value)} /><small>Cámbiala cuando modifiques los textos. Se guarda con cada pedido.{" "}<button type="button" className="underline" onClick={() => set("since", today())}>Usar hoy</button></small></label>
        </div>
      </article>

      <article className="sa-card">
        <h3><FileText size={19} /> Textos</h3>
        <p className="text-sm text-muted-foreground">Son una base redactada según las normas colombianas de consumo y datos personales. Pide a un abogado que la revise antes de darla por definitiva.</p>
        <div className="sa-seg">{LEGAL_SLUGS.map((s) => <button key={s} type="button" className={doc === s ? "on" : ""} aria-pressed={doc === s} onClick={() => setDoc(s)}>{LEGAL_DOCS[s]}{d.texts[s] !== undefined && d.texts[s] !== LEGAL_TEXTS[s] ? " •" : ""}</button>)}</div>
        <label className="sa-field"><span>{LEGAL_DOCS[doc]}</span>
          <textarea className="adm-field" rows={14} maxLength={LEGAL_MAX} value={text} onChange={(e) => setD((x) => x && { ...x, texts: { ...x.texts, [doc]: e.target.value } })} />
          <small>«## » crea un título, «- » una lista, **así** va en negrita y [texto](https://enlace) crea un enlace. Los datos entre llaves, como {"{titular}"} o {"{correo}"}, se llenan solos.</small>
        </label>
        <div className="flex flex-wrap gap-2">
          {text !== LEGAL_TEXTS[doc] && <button type="button" className="btn-ghost sm" onClick={() => setD((x) => { if (!x) return x; const texts = { ...x.texts }; delete texts[doc]; return { ...x, texts }; })}><RotateCcw size={14} /> Volver al original</button>}
          {q.data.on && <a className="btn-ghost sm" href={`/r/${tenant.slug}/legal/${doc}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Ver en la web</a>}
        </div>
        <details><summary className="cursor-pointer text-sm font-semibold">Vista previa</summary><div className="lg-doc lg-preview"><LegalText text={fillLegal(text, normalizeLegal(d), brand, domain, tenant.country)} /></div></details>
      </article>

      <div className="sa-save"><div className="flex flex-wrap gap-2">
        <button className="btn-fire sm" disabled={!changed || busy} onClick={() => (q.data.on && !d.on ? setAsk("off") : save.mutate(d))}>{save.isPending ? "Guardando…" : "Guardar legal"}</button>
        {changed && <button className="btn-ghost sm" disabled={busy} onClick={() => setD(q.data)}>Descartar cambios</button>}
        <button className="btn-ghost sm" disabled={busy || !Object.keys(q.data.texts).length} onClick={() => setAsk("reset")}><RotateCcw size={14} /> Restaurar textos</button>
      </div></div>
      <ConfirmDialog open={ask === "off"} title="¿Ocultar la parte legal?" confirmLabel="Ocultar" text="Se quitan las páginas legales, el aviso de cookies y la autorización de datos en el pedido. La ley colombiana exige esa autorización y esa información."
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); save.mutate(d); }} />
      <ConfirmDialog open={ask === "reset"} title="¿Restaurar los textos originales?" confirmLabel="Restaurar" text="Se pierden los cambios hechos en los seis textos. Las condiciones de domicilio y la vigencia se conservan."
        onCancel={() => setAsk(null)} onConfirm={() => { setAsk(null); reset.mutate(); }} />
    </>
  );
}
