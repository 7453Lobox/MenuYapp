import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { FileText, Languages, Loader2, ScanText, Trash2, X } from "lucide-react";
import { MoneyInput } from "@/components/admin/MoneyInput";
import { readPhoto } from "@/components/admin/readImage";
import { aiMenu, MAX_PAGES, type ScanDish, type ScanFile } from "@/lib/ai";
import { LANGS, LANG_NAME, type Lang } from "@/i18n/langs";
import { useTenant } from "@/lib/site-context";

const message = (e: unknown) => (e instanceof Error ? e.message : "No se pudo completar");
const asBase64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(new Error("No se pudo leer el archivo")); r.readAsDataURL(f); });
type Page = ScanFile & { name: string };
type Row = ScanDish & { on: boolean };

/** Smart assistant: reads a printed menu from photos and translates the menu. The owner always reviews before saving. */
export function AiDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const call = useServerFn(aiMenu), base = useTenant().lang, alive = useRef(true);
  const [mode, setMode] = useState<"scan" | "langs">("scan"), [pages, setPages] = useState<Page[]>([]), [found, setFound] = useState<Row[] | null>(null);
  const [langs, setLangs] = useState<Lang[]>(LANGS.filter((l) => l !== base)), [busy, setBusy] = useState("");
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); }; addEventListener("keydown", esc); return () => removeEventListener("keydown", esc); }, [busy, onClose]);

  const pick = async (list: FileList | null) => {
    try {
      const next: Page[] = [];
      for (const f of [...(list ?? [])].slice(0, MAX_PAGES - pages.length)) {
        if (f.type === "application/pdf") { if (f.size > 8 * 1024 * 1024) throw new Error("El PDF pesa más de 8 MB"); next.push({ name: f.name, type: "application/pdf", data: await asBase64(f) }); continue; }
        const [head, data] = (await readPhoto(f, 2000)).split(",") as [string, string];
        next.push({ name: f.name, type: head.includes("webp") ? "image/webp" : "image/jpeg", data });
      }
      setPages((p) => [...p, ...next]);
    } catch (e) { toast.error(message(e)); }
  };
  const wait = async (id: string) => {
    for (;;) {
      await new Promise((r) => setTimeout(r, 2000));
      if (!alive.current) return null;
      const r = await call({ data: { action: "job", id } });
      if (!("job" in r) || !r.job) throw new Error("No se pudo completar");
      if (r.job.state === "failed") throw new Error(r.job.error ?? "No se pudo completar");
      if (r.job.state === "done") return r.job;
    }
  };
  const run = async (label: string, fn: () => Promise<void>) => { setBusy(label); try { await fn(); } catch (e) { toast.error(message(e)); } finally { if (alive.current) setBusy(""); } };
  const scan = () => run("Leyendo tu carta. Puede tardar un par de minutos…", async () => {
    const r = await call({ data: { action: "scan", files: pages.map(({ type, data }) => ({ type, data })) } });
    const j = "id" in r && r.id ? await wait(r.id) : null;
    if (j?.dishes) setFound(j.dishes.map((d) => ({ ...d, on: true })));
  });
  const add = () => run("Agregando los platos…", async () => {
    const dishes = (found ?? []).filter((d) => d.on).map(({ on: _on, ...d }) => d);
    await call({ data: { action: "add", dishes } });
    toast.success(dishes.length === 1 ? "1 plato agregado a tu carta" : `${dishes.length} platos agregados a tu carta`); onChanged(); onClose();
  });
  const translate = () => run("Traduciendo tu carta…", async () => {
    const r = await call({ data: { action: "translate", langs } });
    if ("id" in r && !r.id) { toast.success("Tu carta ya está traducida a esos idiomas"); return; }
    try { if ("id" in r && r.id && await wait(r.id)) { toast.success("Carta traducida. Puedes ajustar cada texto en «Otros idiomas»."); onClose(); } } finally { onChanged(); }
  });
  const edit = (n: number, v: Partial<Row>) => setFound((f) => f && f.map((d, k) => (k === n ? { ...d, ...v } : d)));
  const count = found?.filter((d) => d.on).length ?? 0, noPrice = found?.filter((d) => d.on && !d.price && !d.sizes.length).length ?? 0;
  return (
    <div className="overlay" role="presentation" onClick={() => { if (!busy) onClose(); }}>
      <section className="sheet ed-sheet" role="dialog" aria-modal="true" aria-label="Asistente de la carta" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="sheet-x" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        <div className="sheet-body grid gap-4">
          <h3 className="sheet-title">{found ? "Revisa antes de guardar" : "Asistente de la carta"}</h3>
          {busy ? <p className="ed-empty" role="status"><Loader2 size={30} className="animate-spin" /><b>{busy}</b><span className="ed-help">Deja esta ventana abierta.</span></p> : found ? <>
            <p className="ed-help">Encontramos {found.length} platos. Corrige lo que haga falta y quita los que no quieras.{noPrice > 0 && ` ${noPrice} sin precio quedarán ocultos hasta que lo escribas.`}</p>
            <ul className="grid gap-2">{found.map((d, n) => (
              <li key={n} className={`ai-row ${d.on ? "" : "opacity-50"}`}>
                <input type="checkbox" checked={d.on} onChange={(e) => edit(n, { on: e.target.checked })} aria-label={`Agregar ${d.name}`} />
                <input className="adm-field" value={d.name} maxLength={80} onChange={(e) => edit(n, { name: e.target.value })} aria-label="Nombre" />
                {d.sizes.length ? <span className="ed-help">{d.sizes.map((s) => s.name).join(" · ")}</span> : <MoneyInput value={d.price || null} onChange={(v) => edit(n, { price: v ?? 0 })} placeholder="Precio" />}
                <input className="adm-field ai-cat" value={d.category} maxLength={60} onChange={(e) => edit(n, { category: e.target.value })} aria-label="Categoría" />
                {d.desc && <small className="ai-desc">{d.desc}</small>}
              </li>))}</ul>
            <div className="ed-foot"><button type="button" className="btn-ghost" onClick={() => setFound(null)}>Atrás</button><button type="button" className="btn-fire grow justify-center" disabled={!count} onClick={() => void add()}>Agregar {count} a mi carta</button></div>
          </> : <>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`qr-seg ${mode === "scan" ? "on" : ""}`} aria-pressed={mode === "scan"} onClick={() => setMode("scan")}><ScanText size={16} /> Leer mi carta</button>
              <button type="button" className={`qr-seg ${mode === "langs" ? "on" : ""}`} aria-pressed={mode === "langs"} onClick={() => setMode("langs")}><Languages size={16} /> Traducir</button>
            </div>
            {mode === "scan" ? <>
              <p>Sube fotos nítidas de tu carta impresa o el PDF. Sacamos platos, precios y descripciones, y tú los revisas antes de publicar.</p>
              <label className="ai-drop"><ScanText size={26} /><b>Elegir fotos o PDF</b><small>Hasta {MAX_PAGES} archivos</small><input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={pages.length >= MAX_PAGES} onChange={(e) => { void pick(e.target.files).finally(() => { e.target.value = ""; }); }} /></label>
              {pages.map((p, n) => <div key={n} className="ed-cat">{p.type === "application/pdf" ? <FileText size={22} /> : <img src={`data:${p.type};base64,${p.data}`} alt="" className="h-11 w-11 rounded-lg object-cover" />}<span className="min-w-0 flex-1 truncate">{p.name}</span><button type="button" className="ed-ico risk" onClick={() => setPages(pages.filter((_, k) => k !== n))} aria-label={`Quitar ${p.name}`}><Trash2 size={16} /></button></div>)}
              <button type="button" className="btn-fire justify-center" disabled={!pages.length} onClick={() => void scan()}>Leer mi carta</button>
            </> : <>
              <p>Completa los textos que falten en cada idioma. Lo que tú escribiste no cambia.</p>
              <div className="flex flex-wrap gap-4">{LANGS.filter((l) => l !== base).map((l) => <label key={l} className="inline-flex items-center gap-2"><input type="checkbox" checked={langs.includes(l)} onChange={(e) => setLangs(e.target.checked ? [...langs, l] : langs.filter((x) => x !== l))} /> {LANG_NAME[l]}</label>)}</div>
              <button type="button" className="btn-fire justify-center" disabled={!langs.length} onClick={() => void translate()}>Traducir mi carta</button>
            </>}
            <p className="ed-help">Usa inteligencia artificial: puede equivocarse, así que revisa precios e ingredientes.</p>
          </>}
        </div>
      </section>
    </div>
  );
}
