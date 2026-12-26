import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lookCss, newDesign, normalizeDesign, resolveLook, variant, type Design, type Look } from "@/templates/design";
import { useBrand } from "./brand-context";
import { DEFAULT_SITE, siteQuery } from "./site-context";

type Value = Look & { /** Shown inside the design editor: nothing can be ordered. */ editing: boolean };
const Ctx = createContext<Value>({ ...resolveLook("brasa"), editing: false });
export const useLook = () => useContext(Ctx);
/** Messages between the editor and the menu it shows. Both are the same site. */
export type LookMessage = { my: "look"; design: Design } | { my: "look-ready" } | { my: "look-open"; panel: string };

/** Design in force of the restaurant. In the editor it follows, live, what is being tried. */
export function LookProvider({ children }: { children: ReactNode }) {
  const brand = useBrand(), qc = useQueryClient(), site = useQuery(siteQuery).data ?? DEFAULT_SITE;
  const asked = useRouterState({ select: (s) => s.location.search as Record<string, unknown> });
  // Kept while moving between the home page and the menu, which drops the address parameters.
  const [editing] = useState(() => String(asked["editar"] ?? "") === "1"), [seen] = useState(() => (site.tenant.demo ? variant(asked["ver"])?.id : undefined));
  const [trying, setTrying] = useState<Design | null>(null);
  useEffect(() => {
    if (!editing || window.parent === window) return;
    const tell = (m: LookMessage) => window.parent.postMessage(m, location.origin);
    const hear = (e: MessageEvent) => { if (e.origin !== location.origin || e.source !== window.parent) return; const m = e.data as LookMessage | null; if (m?.my === "look") setTrying(normalizeDesign(m.design)); };
    // Touching a part of the menu opens its options in the editor.
    const touch = (e: MouseEvent) => { const t = e.target as Element; const p = t.closest(".carta-hero, .topbar, .hw-hero") ? "encabezado" : t.closest(".cat-banner, .cat-h") ? "categorias" : t.closest(".sticky-tools, .carta-facts") ? "ver" : t.closest(".item, .rcard") ? "platos" : ""; if (p) tell({ my: "look-open", panel: p }); };
    addEventListener("message", hear); document.addEventListener("click", touch, true); tell({ my: "look-ready" });
    return () => { removeEventListener("message", hear); document.removeEventListener("click", touch, true); };
  }, [editing]);
  // A scheduled design starts or ends: the open phones change by themselves.
  useEffect(() => {
    if (!site.designUntil) return;
    const ms = new Date(site.designUntil).getTime() - Date.now(), t = setTimeout(() => void qc.invalidateQueries({ queryKey: siteQuery.queryKey }), Math.max(5000, Math.min(ms, 2 ** 31 - 1)) + Math.random() * 4000);
    return () => clearTimeout(t);
  }, [site.designUntil, qc]);
  const design = trying ?? (seen ? newDesign(seen) : site.design), tpl = site.tenant.template;
  const value = useMemo(() => ({ ...resolveLook(tpl, design, { primary: brand.primary, accent: brand.accent }), editing }), [tpl, design, brand.primary, brand.accent, editing]);
  return (
    <Ctx.Provider value={value}>
      {/* Only validated colours and known names reach this style. */}
      <style dangerouslySetInnerHTML={{ __html: lookCss(value) }} />
      {children}
    </Ctx.Provider>
  );
}
/** Marks for the stylesheet. The original templates carry none, so they look exactly as always. */
export function LookFrame({ children }: { children: ReactNode }) {
  const l = useLook(), off = (Object.keys(l.show) as (keyof typeof l.show)[]).filter((k) => !l.show[k]).join(" ");
  return <div className="lk" style={{ display: "contents" }} {...(l.plain ? {} : { "data-lk": "", "data-deco": l.deco, "data-shape": l.shape, "data-btn": l.btn, "data-list": l.list })} data-off={off}>{children}</div>;
}
