import { createElement, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, Smartphone, X } from "lucide-react";
import type { Model3d } from "@/lib/menu";
import { useLang } from "@/i18n/site";

type Viewer = HTMLElement & { activateAR?: () => Promise<void>; canActivateAR?: boolean };
let loading: Promise<void> | undefined;
/** The 3D engine is heavy: it is downloaded only when someone opens a dish in 3D. Its decoders come from this site. */
const DECODERS = { dracoDecoderLocation: "/vendor/draco/", ktx2TranscoderLocation: "/vendor/basis/" };
export const loadViewer = () => (loading ??= (async () => {
  // Read by the engine while it starts, so it never asks another site for its decoders.
  const w = window as unknown as { ModelViewerElement?: object };
  w.ModelViewerElement ??= { ...DECODERS };
  Object.assign((await import("@google/model-viewer")).ModelViewerElement, DECODERS);
})().catch((e: unknown) => { loading = undefined; throw e; }));

export type ArTexts = { loading: string; failed: string; ar: string; hint: string; phone: string };
/** 3D dish that turns with the finger, and the button that places it on the table (Android and iPhone, no app). */
export function ModelStage({ model, name, texts, auto = true, className = "", orbit }: { model: Model3d; name: string; texts: ArTexts; auto?: boolean; className?: string; orbit?: string }) {
  const ref = useRef<Viewer | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [engine, setEngine] = useState(false);
  const [canAr, setCanAr] = useState(false);
  useEffect(() => { let on = true; loadViewer().then(() => on && setEngine(true)).catch(() => on && setState("failed")); return () => { on = false; }; }, []);
  useEffect(() => {
    const el = ref.current;
    if (!engine || !el) return;
    const ok = () => { setState("ready"); setCanAr(!!el.canActivateAR); }, bad = () => setState("failed");
    el.addEventListener("load", ok); el.addEventListener("error", bad);
    return () => { el.removeEventListener("load", ok); el.removeEventListener("error", bad); };
  }, [engine, model.glb]);
  return (
    <div className={`ar-stage ${className}`}>
      {engine && createElement("model-viewer", {
        ref, src: model.glb, ...(model.usdz ? { "ios-src": model.usdz } : {}), ...(model.poster ? { poster: model.poster } : {}), alt: name,
        ar: true, "ar-modes": "webxr scene-viewer quick-look", "ar-scale": "fixed", "camera-controls": true, "touch-action": "pan-y", ...(auto ? { "auto-rotate": true } : {}), ...(orbit ? { "camera-orbit": orbit } : {}),
        "shadow-intensity": "1", exposure: "1.05", "interaction-prompt": "none", loading: "eager",
      }, <span slot="ar-button" key="b" />)}
      {state === "loading" && <div className="ar-msg">{model.poster && !engine && <img src={model.poster} alt="" />}<span><Box size={18} className="animate-pulse" /> {texts.loading}</span></div>}
      {state === "failed" && <div className="ar-msg" role="alert">{model.poster && <img src={model.poster} alt={name} />}<span>{texts.failed}</span></div>}
      {state === "ready" && <div className="ar-bar">
        {canAr ? <button type="button" className="btn-fire" onClick={() => void ref.current?.activateAR?.()}><Smartphone size={17} /> {texts.ar}</button> : <small>{matchMedia("(pointer: coarse)").matches ? texts.hint : texts.phone}</small>}
      </div>}
    </div>
  );
}
export function useArTexts(): ArTexts {
  const { t } = useLang();
  return { loading: t("loading3d"), failed: t("failed3d"), ar: t("viewAr"), hint: t("arHint"), phone: t("arPhone") };
}
export function ArViewer({ model, name, onClose }: { model: Model3d; name: string; onClose: () => void }) {
  const { t } = useLang(), texts = useArTexts(), x = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    x.current?.focus();
    // Capture: Escape closes the viewer and leaves the dish sheet open.
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };
    addEventListener("keydown", k, true);
    return () => removeEventListener("keydown", k, true);
  }, [onClose]);
  return createPortal(
    <div className="ar-full" role="dialog" aria-modal="true" aria-label={name}>
      <header><b>{name}</b><small>{texts.hint}</small><button ref={x} type="button" className="icon-btn" onClick={onClose} aria-label={t("close")}><X size={20} /></button></header>
      <ModelStage model={model} name={name} texts={texts} />
    </div>, document.body);
}
