import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ImageUp, Monitor, RotateCcw, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { READY, SAMPLE } from "@/components/admin/AuthPage";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { readPhoto } from "@/components/admin/readImage";
import { BLUR_MAX, DEFAULT_LOOK, SCREENS, ZOOM_MAX, type LoginLook as Look, type LoginPhoto, type Screen } from "@/lib/login-look";
import { loginLookAdmin } from "@/lib/login-look.functions";
import { Card, fail } from "./shared";

const KEY = ["login-look-admin"] as const;
const INFO: Record<Screen, { label: string; note: string; w: number; h: number; icon: typeof Monitor }> = {
  pc: { label: "Computador", note: "Horizontal, con la persona o el plato al lado derecho: a la izquierda va el formulario. Ideal 1920 × 1080.", w: 1366, h: 768, icon: Monitor },
  phone: { label: "Celular", note: "Vertical. Se ve arriba, encima del formulario. Ideal 1080 × 1440.", w: 390, h: 844, icon: Smartphone },
};
const same = (a: Look, b: Look) => JSON.stringify(a) === JSON.stringify(b);

/** SuperAdmin: the photo behind every sign-in page, one for computers and one for phones. */
export function LoginLook() {
  const qc = useQueryClient(), call = useServerFn(loginLookAdmin), q = useQuery({ queryKey: KEY, queryFn: () => call({ data: { action: "get" } }) });
  const [look, setLook] = useState<Look>(DEFAULT_LOOK), [ask, setAsk] = useState<"save" | "reset" | null>(null);
  useEffect(() => { if (q.data) setLook(q.data.look); }, [q.data]);
  const m = useMutation({
    mutationFn: (action: "save" | "reset") => call({ data: action === "save" ? { action, look } : { action } }),
    onSuccess: (r, action) => { qc.setQueryData(KEY, r); setLook(r.look); void qc.invalidateQueries({ queryKey: ["login-look"] }); toast.success(action === "save" ? "Pantalla de ingreso guardada" : "Volvieron las fotos originales"); }, onError: fail,
  });
  if (!q.data) return <p>{q.isError ? "No se pudo cargar. Revisa tu conexión." : "Cargando…"}</p>;
  const set = (s: Screen, p: Partial<LoginPhoto>) => setLook((l) => ({ ...l, [s]: { ...l[s], ...p } })), changed = !same(look, q.data.look);
  return (
    <>
      <p className="ed-help">Se usa en todas las pantallas de ingreso: la tuya, la de los restaurantes y su equipo. Los restaurantes no pueden cambiarla.</p>
      {SCREENS.map((s) => { const { label, note, icon: I } = INFO[s], p = look[s]; return (
        <Card key={s} title={label} note={note} end={<I size={22} />}>
          <div className={`ll ${s}`}>
            <Preview screen={s} look={look} />
            <div className="ll-set">
              <label className="btn-ghost sm w-fit cursor-pointer"><ImageUp size={15} /> Cambiar la foto<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) readPhoto(f, 1920).then((src) => set(s, { src, x: 50, y: 50, zoom: 1 })).catch(fail); }} /></label>
              <Slide label="Mover a los lados" value={p.x} max={100} onChange={(x) => set(s, { x })} />
              <Slide label="Subir o bajar" value={p.y} max={100} onChange={(y) => set(s, { y })} />
              <Slide label="Acercar" value={p.zoom} min={1} max={ZOOM_MAX} step={0.01} show={`${Math.round(p.zoom * 100)} %`} onChange={(zoom) => set(s, { zoom })} />
              {s === "pc" && <Slide label="Desenfocar el lado del formulario" value={look.blur} max={BLUR_MAX} show={look.blur ? String(look.blur) : "Sin desenfoque"} onChange={(blur) => setLook((l) => ({ ...l, blur }))} />}
              <small className="ed-help">Si la foto no se mueve hacia algún lado, acércala un poco.</small>
            </div>
          </div>
        </Card>); })}
      <div className="sa-save"><div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-fire sm" disabled={!changed || m.isPending} onClick={() => setAsk("save")}>{m.isPending ? "Guardando…" : "Guardar pantalla de ingreso"}</button>
        {changed && <button type="button" className="btn-ghost sm" disabled={m.isPending} onClick={() => setLook(q.data.look)}>Descartar cambios</button>}
        {q.data.custom && <button type="button" className="btn-ghost sm" disabled={m.isPending} onClick={() => setAsk("reset")}><RotateCcw size={14} /> Volver a las fotos originales</button>}
      </div></div>
      <ConfirmDialog open={ask === "save"} title="¿Guardar la pantalla de ingreso?" text="El cambio se ve enseguida en todas las pantallas de ingreso." confirmLabel="Guardar" onConfirm={() => { setAsk(null); m.mutate("save"); }} onCancel={() => setAsk(null)} />
      <ConfirmDialog open={ask === "reset"} title="¿Volver a las fotos originales?" text="Se quitan las fotos que subiste y su acomodo." confirmLabel="Volver a las originales" onConfirm={() => { setAsk(null); m.mutate("reset"); }} onCancel={() => setAsk(null)} />
    </>
  );
}

function Slide({ label, value, min = 0, max, step = 1, show, onChange }: { label: string; value: number; min?: number; max: number; step?: number; show?: string; onChange: (n: number) => void }) {
  return <label className="ll-slide"><span>{label}{show && <b>{show}</b>}</span><input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} onChange={(e) => onChange(Number(e.target.value))} /></label>;
}

/** The real page at its real size, made smaller: what is seen here is what people will see. */
function Preview({ screen, look }: { screen: Screen; look: Look }) {
  const { w, h, label } = INFO[screen], box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null), [k, setK] = useState(0), [ready, setReady] = useState(0);
  useEffect(() => { const o = new ResizeObserver(([e]) => setK(e!.contentRect.width / w)); o.observe(box.current!); return () => o.disconnect(); }, [w]);
  useEffect(() => { const hear = (e: MessageEvent) => { if (e.origin === location.origin && e.source === frame.current?.contentWindow && e.data?.type === READY) setReady((n) => n + 1); }; addEventListener("message", hear); return () => removeEventListener("message", hear); }, []);
  useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage({ type: SAMPLE, look }, location.origin); }, [look, ready]);
  return <div ref={box} className="ll-view" style={{ aspectRatio: `${w} / ${h}` }}><iframe ref={frame} title={`Vista previa: ${label}`} src="/ingresar?muestra=1" tabIndex={-1} style={{ width: w, height: h, transform: `scale(${k})` }} /></div>;
}
