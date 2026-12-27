import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { ArrowRight, Globe, Menu, X } from "lucide-react";
import { Logo } from "@/components/app/Pages";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { LANG_NAME, LANGS } from "@/i18n/langs";
import { localPath } from "@/i18n/path";
import { CURRENCIES, type Currency } from "@/lib/country";
import { useScrollFx } from "@/lib/scroll-fx";
import { useSales } from "./context";

export function LangPicker({ id }: { id: string }) {
  const { lang, t } = useSales(), path = useRouterState({ select: (s) => s.location.pathname });
  const bare = lang === "es" ? path : path.replace(`/${lang}`, "") || "/";
  return (
    <span className="sl-lang"><Globe size={16} aria-hidden /><label className="sr-only" htmlFor={id}>{t.nav.lang}</label>
      <select id={id} value={lang} onChange={(e) => { window.location.href = localPath(e.target.value as typeof lang, bare) + window.location.search; }}>{LANGS.map((l) => <option key={l} value={l}>{LANG_NAME[l]}</option>)}</select></span>
  );
}
export function CurrencyPicker() {
  const { t, data, currency, converted, setCurrency } = useSales();
  // Only currencies with a live exchange rate; without rates, prices stay in Colombian pesos.
  const list = (Object.keys(CURRENCIES) as Currency[]).filter((c) => c === "COP" || data.rates?.[c]);
  if (list.length < 2) return null;
  return <select className="sl-cur" aria-label={t.nav.currency} value={converted ? currency : "COP"} onChange={(e) => setCurrency(e.target.value as Currency)}>{list.map((c) => <option key={c}>{c}</option>)}</select>;
}

function Nav() {
  const { t, to } = useSales(), [open, setOpen] = useState(false), [solid, setSolid] = useState(false), btn = useRef<HTMLButtonElement>(null);
  const links: [string, string][] = [[t.nav.features, "/caracteristicas"], [t.nav.templates, "/plantillas"], [t.nav.ar, "/menu-3d"], [t.nav.roi, "/#calculadora"], [t.nav.prices, "/precios"], [t.nav.faq, "/preguntas"]];
  const href = (p: string) => (p.startsWith("/#") ? `${to("/")}${p.slice(1)}` : to(p));
  useEffect(() => { const f = () => setSolid(scrollY > 12); f(); addEventListener("scroll", f, { passive: true }); return () => removeEventListener("scroll", f); }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.body.style.overflow = "hidden"; addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", k); };
  }, [open]);
  return (
    <header className={`sl-nav ${solid || open ? "solid" : ""}`}>
      <a className="sl-skip" href="#contenido">{t.nav.skip}</a>
      <div className="sl-wrap sl-nav-in">
        <a href={to("/")} aria-label="MenuYApp"><Logo /></a>
        <nav className="sl-links" aria-label={t.nav.menu}>{links.map(([n, p]) => <a key={p} href={href(p)}>{n}</a>)}</nav>
        <div className="sl-nav-end"><LangPicker id="lang-top" /><a className="sl-in" href="/ingresar">{t.nav.signIn}</a><a className="btn-fire sm" href={to("/crear")}>{t.nav.create}</a>
          <button ref={btn} type="button" className="sl-burger" aria-expanded={open} aria-controls="menu-movil" aria-label={open ? t.nav.close : t.nav.menu} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button></div>
      </div>
      {open && <div className="sl-sheet" id="menu-movil"><nav>{links.map(([n, p]) => <a key={p} href={href(p)} onClick={() => setOpen(false)}>{n}</a>)}<a href="/ingresar">{t.nav.signIn}</a></nav><LangPicker id="lang-m" /><a className="btn-fire" href={to("/crear")}>{t.nav.create} <ArrowRight size={17} /></a></div>}
    </header>
  );
}
export const MODULE_SLUGS = ["carta", "pedidos", "caja", "cocina", "mesero", "domicilios", "panel", "sedes", "factura"] as const;
export const NICHE_SLUGS = ["hamburgueserias", "pizzerias", "sushi", "cafeterias", "bares", "comida-rapida", "saludable", "alta-cocina"] as const;

function Footer() {
  const { t, to, wa } = useSales();
  return (
    <footer className="sl-foot">
      <div className="sl-wrap sl-foot-in">
        <div><Logo dark /><p>{t.foot.text}</p><LangPicker id="lang-foot" /></div>
        <nav aria-label={t.foot.product}><b>{t.foot.product}</b>{MODULE_SLUGS.map((k) => <a key={k} href={to(`/caracteristicas/${k}`)}>{t.features[k]!.name}</a>)}<a href={to("/menu-3d")}>{t.nav.ar}</a></nav>
        <nav aria-label={t.foot.business}><b>{t.foot.business}</b>{NICHE_SLUGS.map((k) => <a key={k} href={to(`/para/${k}`)}>{t.niche.items[k]!.name}</a>)}</nav>
        <nav aria-label={t.foot.company}><b>{t.foot.company}</b><a href={to("/plantillas")}>{t.nav.templates}</a><a href={to("/llave-en-mano")}>{t.ways.done.name}</a><a href={to("/precios")}>{t.nav.prices}</a><a href={to("/preguntas")}>{t.nav.faq}</a><a href="/ingresar">{t.nav.signIn}</a><a href={wa()} target="_blank" rel="noopener noreferrer">WhatsApp</a><a href="mailto:hola@menuyapp.com">hola@menuyapp.com</a></nav>
        <nav aria-label={t.foot.legal}><b>{t.foot.legal}</b><a href={to("/terminos")}>{t.foot.terms}</a><a href={to("/privacidad")}>{t.foot.privacy}</a><a href={to("/garantias")}>{t.foot.guarantee}</a><a href={to("/tratamiento-de-datos")}>{t.foot.habeas}</a><a href={to("/cookies")}>{t.foot.cookies}</a></nav>
      </div>
      <div className="sl-wrap sl-foot-end"><span>© {new Date().getFullYear()} MenuYApp. {t.foot.rights} {t.foot.by} <a href="https://www.xatrix.co/" target="_blank" rel="noopener">Xatrix.co</a></span></div>
    </footer>
  );
}
/** It steps aside while the three promises of the first screen pass behind it: on a phone it covered the last one. */
function FloatingWa() {
  const { t, wa } = useSales(), ref = useRef<HTMLAnchorElement>(null), [away, setAway] = useState(false);
  useEffect(() => {
    const f = () => { const a = ref.current?.getBoundingClientRect(); if (a) setAway([...document.querySelectorAll(".sl-badges li")].some((x) => { const b = x.getBoundingClientRect(); return b.right > a.left - 8 && b.left < a.right && b.bottom > a.top - 16 && b.top < a.bottom + 16; })); };
    f(); addEventListener("scroll", f, { passive: true }); addEventListener("resize", f); return () => { removeEventListener("scroll", f); removeEventListener("resize", f); };
  }, []);
  return <a ref={ref} className={`sl-wa ${away ? "away" : ""}`} href={wa()} target="_blank" rel="noopener noreferrer" aria-label={t.final.wa}><WhatsAppIcon size={28} /></a>;
}
export function Shell({ children, bare = false }: { children: ReactNode; bare?: boolean }) {
  useScrollFx();
  return (
    <div className="sl">
      <Nav /><main id="contenido">{children}</main>{!bare && <Footer />}
      {!bare && <FloatingWa />}
    </div>
  );
}
