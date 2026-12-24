import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Download, ExternalLink, FileArchive, Printer, Upload, RotateCcw } from "lucide-react";
import { useBrand } from "@/lib/brand-context";
import { InstagramQrCard } from "@/components/admin/InstagramQrCard";
import { defaultQrUrl, resolveQrUrl } from "@/lib/qr-url";
import { siteAddress } from "@/lib/seo";
import { useTenant } from "@/lib/site-context";
import { lsKey } from "@/lib/tenant";
import { loadQrLogo, saveQrLogo } from "@/lib/qr-logo";
import { buildPdf, buildTablesZip, renderCard, saveBlob, tableSheets } from "@/lib/qr-print";

const QR_COLOR = "#000000";
const MAX_TABLES = 200;
const PRINT_KEY = () => lsKey("qr-print");
type PrintPrefs = { withTable: boolean; scope: "all" | "one"; tables: number; table: number; nfc: boolean };
const DEFAULT_PREFS: PrintPrefs = { withTable: false, scope: "all", tables: 10, table: 1, nfc: false };
const clampInt = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(v) ? v : min)));

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="mt-0.5 inline-flex shrink-0">
      <span className={`adm-switch ${on ? "on" : ""}`} />
    </button>
  );
}

async function compressLogo(file: File): Promise<string> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = src; await img.decode();
    const scale = Math.min(1, 600 / img.naturalWidth, 300 / img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  } finally { URL.revokeObjectURL(src); }
}

export function QrPanel() {
  const { name, logoSrc: defaultLogo } = useBrand();
  const { slug } = useTenant(), domain = siteAddress(slug);
  const QR_DEFAULT_URL = defaultQrUrl(domain);
  const [url, setUrl] = useState(QR_DEFAULT_URL);
  const [draft, setDraft] = useState(QR_DEFAULT_URL);
  const [error, setError] = useState("");
  const [svg, setSvg] = useState("");
  const [customLogo, setCustomLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const logo = customLogo ?? defaultLogo;
  const [prefs, setPrefs] = useState<PrintPrefs>(DEFAULT_PREFS);
  const [preview, setPreview] = useState("");
  const [working, setWorking] = useState("");
  const setPref = <K extends keyof PrintPrefs>(k: K, v: PrintPrefs[K]) => setPrefs((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    try { const s = localStorage.getItem(PRINT_KEY()); if (s) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(s) }); } catch { /* ignore */ }
  }, []);
  useEffect(() => { try { localStorage.setItem(PRINT_KEY(), JSON.stringify(prefs)); } catch { /* ignore */ } }, [prefs]);

  useEffect(() => { setUrl(defaultQrUrl(domain)); setDraft(defaultQrUrl(domain)); }, [domain]);
  useEffect(() => { loadQrLogo().then(setCustomLogo).catch(() => {}); }, []);
  useEffect(() => {
    QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0, color: { dark: QR_COLOR, light: "#ffffff" } }).then(setSvg);
  }, [url]);
  const host = new URL(url).host + (new URL(url).pathname + new URL(url).hash).replace(/^\/$/, "");
  const logoSrc = logo.startsWith("data:") ? logo : typeof window === "undefined" ? logo : new URL(logo, window.location.origin).toString();
  const base = { url, host, logo: logoSrc, name, nfc: prefs.nfc, color: QR_COLOR };
  const previewTable = prefs.withTable ? (prefs.scope === "one" ? prefs.table : 1) : null;
  const sheets = prefs.withTable && prefs.scope === "all" ? tableSheets(1, prefs.tables).length : 1;

  // Live preview: the same drawing that goes into the PDF.
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      renderCard({ ...base, table: previewTable }).then((c) => { if (alive) setPreview(c.toDataURL("image/png")); }).catch(() => {});
    }, 150);
    return () => { alive = false; clearTimeout(t); };
  }, [url, logoSrc, name, prefs.nfc, previewTable]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = () => {
    const r = resolveQrUrl(draft, domain);
    if (!r.ok) { setError(r.error); toast.error(r.error); return; }
    setError(""); setUrl(r.url); setDraft(r.url); toast.success("QR actualizado");
  };
  const resetUrl = () => { setUrl(QR_DEFAULT_URL); setDraft(QR_DEFAULT_URL); setError(""); };

  const onLogo = async (f?: File) => {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { toast.error("Usa una imagen PNG o JPG"); return; }
    setBusy(true);
    try { const data = await compressLogo(f); await saveQrLogo(data); setCustomLogo(data); toast.success("Logo actualizado"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo subir el logo"); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const resetLogo = async () => {
    setBusy(true);
    try { await saveQrLogo(null); setCustomLogo(null); toast.success("Logo restablecido"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo restablecer"); }
    finally { setBusy(false); }
  };

  const download = async () => {
    const data = await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 1024, color: { dark: QR_COLOR, light: "#ffffff" } });
    const a = document.createElement("a"); a.href = data; a.download = `carta-qr-${slug}.png`; a.click();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast.success("Link copiado"); } catch { toast.error("No se pudo copiar"); } };
  const printSheets = async () => {
    if (working) return;
    try {
      if (!prefs.withTable) {
        setWorking("Generando PDF…");
        saveBlob(await buildPdf(base, [[null, null]]), `QR-${slug}-para-imprimir.pdf`);
      } else if (prefs.scope === "one") {
        setWorking("Generando PDF…");
        const n = prefs.table;
        saveBlob(await buildPdf(base, [[n, n]]), `QR-Mesa-${String(n).padStart(2, "0")}.pdf`);
      } else {
        setWorking(`Generando 0 de ${sheets} hojas…`);
        const zip = await buildTablesZip(base, prefs.tables, (d, t) => setWorking(`Generando ${d} de ${t} hojas…`));
        saveBlob(zip, `QR-${slug}-${prefs.tables}-mesas.zip`);
      }
      toast.success("Listo para imprimir");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo generar el archivo");
    } finally { setWorking(""); }
  };
  const printLabel = !prefs.withTable ? "Descargar PDF para imprimir" : prefs.scope === "one" ? `Descargar PDF · Mesa ${prefs.table}` : `Descargar ZIP · ${sheets} ${sheets === 1 ? "hoja" : "hojas"}`;

  return (
    <section className="border bg-card p-4 sm:p-6 rounded-b-2xl rounded-tr-2xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl text-[var(--amber)]">Carta Digital QR</h2>
          <p className="text-sm text-muted-foreground">Genera, comparte y descarga el código QR para las mesas y la entrada de tu restaurante.</p>
        </div>
        <a href={domain} target="_blank" rel="noopener noreferrer" className="btn-fire"><ExternalLink size={16} /> Abrir carta pública</a>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border bg-[var(--card2)] p-6 flex flex-col items-center gap-5">
          <div className="w-full max-w-xs">
            {preview
              ? <img src={preview} alt="Vista previa del QR para imprimir" className="w-full rounded-3xl shadow-lg" />
              : <div className="aspect-[2/3] w-full rounded-3xl bg-white shadow-lg" />}
            <p className="mt-2 text-center text-xs text-muted-foreground">Vista previa de un ejemplar · se imprimen 2 por hoja carta horizontal</p>
          </div>
          <div className="flex w-full flex-wrap justify-center gap-3 [&>button]:max-w-full [&>button]:whitespace-normal">
            <button className="btn-fire" onClick={download} disabled={!svg}><Download size={16} /> Descargar imagen PNG</button>
            <button className="btn-ghost inline-flex items-center gap-2" onClick={printSheets} disabled={!svg || !!working}>{prefs.withTable && prefs.scope === "all" ? <FileArchive size={16} /> : <Printer size={16} />} {working || printLabel}</button>
          </div>
        </div>
        <div className="space-y-5">
          <div className="rounded-2xl border bg-[var(--card2)] p-5 space-y-4">
            <h3 className="text-base">Opciones de impresión</h3>
            <div className="flex items-start gap-3">
              <Switch on={prefs.withTable} onChange={(v) => setPref("withTable", v)} label="Número de mesa" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">Número de mesa</p>
                <p className="text-xs text-muted-foreground">Imprime el número de cada mesa debajo del QR.</p>
              </div>
            </div>
            {prefs.withTable && (
              <div className="ml-12 space-y-3 rounded-xl border bg-card p-3">
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`qr-seg ${prefs.scope === "all" ? "on" : ""}`} aria-pressed={prefs.scope === "all"} onClick={() => setPref("scope", "all")}>Todas las mesas</button>
                  <button type="button" className={`qr-seg ${prefs.scope === "one" ? "on" : ""}`} aria-pressed={prefs.scope === "one"} onClick={() => setPref("scope", "one")}>Solo una mesa</button>
                </div>
                {prefs.scope === "all" ? (
                  <label className="block text-sm">¿Cuántas mesas tienes?
                    <input type="number" min={1} max={MAX_TABLES} inputMode="numeric" value={prefs.tables} onChange={(e) => setPref("tables", clampInt(e.target.valueAsNumber, 1, MAX_TABLES))} className="adm-field mt-1 !w-28" />
                    <span className="mt-1 block text-xs text-muted-foreground">Se genera un ZIP con {sheets} {sheets === 1 ? "hoja" : "hojas"} (mesas 1 y 2, 3 y 4…) y un PDF con todas juntas.{prefs.tables % 2 === 1 ? ` La mesa ${prefs.tables} sale en sus dos mitades.` : ""}</span>
                  </label>
                ) : (
                  <label className="block text-sm">Número de la mesa
                    <input type="number" min={1} max={MAX_TABLES} inputMode="numeric" value={prefs.table} onChange={(e) => setPref("table", clampInt(e.target.valueAsNumber, 1, MAX_TABLES))} className="adm-field mt-1 !w-28" />
                    <span className="mt-1 block text-xs text-muted-foreground">Una hoja con 2 copias de esa mesa.</span>
                  </label>
                )}
              </div>
            )}
            <div className="flex items-start gap-3">
              <Switch on={prefs.nfc} onChange={(v) => setPref("nfc", v)} label="Zona NFC" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">Zona NFC</p>
                <p className="text-xs text-muted-foreground">Agrega el icono y el mensaje «Acerca tu teléfono aquí». Pega encima una etiqueta NFC (por ejemplo NTAG213) grabada con el enlace de tu carta.</p>
              </div>
            </div>
          </div>
          <div className="rounded-2xl border bg-[var(--card2)] p-5 space-y-3">
            <h3 className="text-base">Logo de la tarjeta</h3>
            <p className="text-xs text-muted-foreground">Sube el logo que aparecerá encima del QR (PNG o JPG, ideal con fondo transparente).</p>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onLogo(e.target.files?.[0])} />
            <div className="flex flex-wrap gap-2">
              <button className="btn-fire" onClick={() => fileRef.current?.click()} disabled={busy}><Upload size={16} /> Subir logo</button>
              {customLogo && <button className="btn-ghost inline-flex items-center gap-2" onClick={resetLogo} disabled={busy}><RotateCcw size={16} /> Restablecer logo</button>}
            </div>
          </div>
          <div className="rounded-2xl border bg-[var(--card2)] p-5">
            <h3 className="text-base">Enlace directo a tu carta</h3>
            <p className="text-xs text-muted-foreground">Puedes generar un QR de otra sección de tu página (ej. /carta o #ejecutivos). No se permiten enlaces de otros sitios.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && apply()} className="adm-field font-mono text-xs flex-1 min-w-0" aria-label="Enlace de la carta" />
              <button className="btn-fire shrink-0" onClick={apply}>Generar QR</button>
            </div>
            {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={copy}>Copiar link</button>
              {url !== QR_DEFAULT_URL && <button className="btn-ghost" onClick={resetUrl}>Volver a la principal</button>}
            </div>
          </div>
          <InstagramQrCard />
          <div className="rounded-2xl border bg-[var(--card2)] p-5 space-y-3">
            <h3 className="text-base">¿Cómo implementarlo en tu local?</h3>
            {["Descarga el PDF (2 por hoja carta horizontal) o la imagen PNG para acrílico de mesa o sticker.",
              "Coloca el código QR en cada mesa, en la barra o en la recepción de tu restaurante.",
              "Tus clientes escanean el código, exploran tus platos y envían su pedido directamente por WhatsApp."].map((t, i) => (
              <div key={i} className="flex gap-3 text-sm"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span><span>{t}</span></div>
            ))}
            <div className="rounded-xl border border-[var(--amber)] bg-[color-mix(in_oklab,var(--amber)_12%,transparent)] p-3 text-xs">
              💡 <b className="text-[var(--amber)]">Sincronización en tiempo real:</b> la carta muestra automáticamente los platos visibles y disponibles. Si marcas un plato como agotado u ocultas uno desde el panel, la carta lo refleja de inmediato.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
