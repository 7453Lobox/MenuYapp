import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Palette, Facebook, Instagram, MessageCircle, Moon, Music2, ShoppingBag, Sun, Volume2, VolumeX } from "lucide-react";
import { fmt } from "@/lib/money";
import { lsKey } from "@/lib/tenant";
import { useLang } from "@/i18n/site";
import { isLang, LANG_NAME, LANGS } from "@/i18n/langs";
import { useBrand } from "@/lib/brand-context";
import { useCart } from "@/lib/cart";
import { allowed, CONSENT_EVENT, openConsent } from "@/lib/consent";
import { LEGAL_DOCS, LEGAL_SLUGS } from "@/lib/legal";
import { useLegalFlags, useSiteContent, useTenant } from "@/lib/site-context";
import { useLook } from "@/lib/look-context";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { loadMuted, playCartToggleSound, setMuted } from "@/lib/sfx";

type Theme = "marca" | "dark" | "light";

/** Theme (brand, dark, light) remembered in this browser and shared with the admin panel. */
export function useSiteTheme() {
  const [theme, setTheme] = useState<Theme>("marca");
  useEffect(() => {
    // In the design editor the menu always shows the restaurant's own colours.
    if (window.parent !== window) return;
    try { const t = localStorage.getItem(lsKey("theme")); if (t === "marca" || t === "dark" || t === "light") setTheme(t); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
    // Remembered only with permission; also when the permission is given after choosing the theme.
    const keep = () => { if (window.parent === window && allowed("prefs")) try { localStorage.setItem(lsKey("theme"), theme); } catch { /* ignore */ } };
    keep();
    window.addEventListener(CONSENT_EVENT, keep);
    return () => window.removeEventListener(CONSENT_EVENT, keep);
  }, [theme]);
  return [theme, setTheme] as const;
}

export function Topbar({ page, ordering = true, menuOnly = false }: { page: "home" | "carta" | "legal"; ordering?: boolean; menuOnly?: boolean }) {
  const [theme, setTheme] = useSiteTheme();
  const [muted, setMute] = useState(false);
  const { count, setOpen } = useCart();
  useEffect(() => { setMute(loadMuted()); }, []);
  const home = page === "home";
  const { name, logoSrc, info } = useBrand();
  const { lang, setLang, t } = useLang(), { editing, v } = useLook();
  const { slug, demo, template } = useTenant(), { content } = useSiteContent();
  const on = (id: string) => content.sections.some((s) => s.id === id && s.on);
  const at = (id: string) => (home ? `#${id}` : `/r/${slug}#${id}`);
  const mark = <>{logoSrc && <img src={logoSrc} alt="" width={44} height={44} />}<span>{name}</span></>;
  return (
    <>
    <div className={`topbar ${demo && !editing ? "with-demo" : ""}`}>
      {home ? <a href="#top" className="top-logo" aria-label={name}>{mark}</a> : <Link to="/r/$slug" params={{ slug }} className="top-logo" aria-label={name}>{mark}</Link>}
      {!menuOnly && (
        <nav className="top-links" aria-label={t("menu")}>
          {on("featured") && <a href={at("destacados")}>{t("featured")}</a>}
          {on("combos") && <a href={at("combos")}>{t("combos")}</a>}
          {ordering && <Link to="/r/$slug/carta" params={{ slug }} className={page === "carta" ? "on" : ""}>{t("menu")}</Link>}
          {on("visit") && <a href={at("visitanos")}>{t("location")}</a>}
        </nav>
      )}
      <div className="top-actions">
        <div className="theme-seg" role="group" aria-label={t("themeBrand")}>
          <button className={theme === "marca" ? "on" : ""} onClick={() => setTheme("marca")} title={t("themeBrand")} aria-label={t("themeBrand")}><Palette size={15} /></button>
          <button className={theme === "dark" ? "on" : ""} onClick={() => setTheme("dark")} title={t("themeDark")} aria-label={t("themeDark")}><Moon size={15} /></button>
          <button className={theme === "light" ? "on" : ""} onClick={() => setTheme("light")} title={t("themeLight")} aria-label={t("themeLight")}><Sun size={15} /></button>
        </div>
        <select className="lang-pick" value={lang} onChange={(e) => { if (isLang(e.target.value)) setLang(e.target.value); }} aria-label={t("language")}>
          {LANGS.map((l) => <option key={l} value={l} label={l.toUpperCase()}>{LANG_NAME[l]}</option>)}
        </select>
        <button className="icon-btn ghost hide-xs" onClick={() => { setMuted(!muted); setMute(!muted); }} aria-label={muted ? t("unmute") : t("mute")}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        {ordering
          ? <button className="cart-pill" onClick={() => { playCartToggleSound(); setOpen(true); }} aria-label={t("myOrder")}>
              <ShoppingBag size={17} /><span className="hide-xs">{t("myOrder")}</span><em>{count}</em>
            </button>
          : <a className="cart-pill" href={info.wa()} target="_blank" rel="noopener noreferrer" aria-label={t("orderWa")}>
              <MessageCircle size={17} /><span className="hide-xs">{t("order")}</span>
            </a>}
      </div>
    </div>
    {demo && !editing && <aside className="demo-bar"><span>{t("demoNote")}</span><a href={`/crear?plantilla=${template}${v.id !== template ? `&estilo=${v.id}` : ""}`}>{t("demoCta")}</a></aside>}
    </>
  );
}

export function SiteFooter() {
  const { name, tagline, slogan, logoSrc, info, whatsapp } = useBrand();
  const legal = useLegalFlags(), { slug, country } = useTenant(), { t } = useLang();
  return (
    <footer className="hw-foot">
      <div className="hw-wrap hw-foot-row">
        <div className="hw-foot-brand">{logoSrc && <img src={logoSrc} alt="" width={64} height={64} loading="lazy" />}<div><b>{name}</b><span>{tagline}</span></div></div>
        {slogan && <p className="hw-foot-slogan">“{slogan}”</p>}
        <div className="social">
          {info.instagram && <a href={info.instagram} target="_blank" rel="noopener noreferrer" aria-label={`Instagram · ${name}`}><Instagram /></a>}
          {info.facebook && <a href={info.facebook} target="_blank" rel="noopener noreferrer" aria-label={`Facebook · ${name}`}><Facebook /></a>}
          {info.tiktok && <a href={info.tiktok} target="_blank" rel="noopener noreferrer" aria-label={`TikTok · ${name}`}><Music2 /></a>}
          {whatsapp && <a href={info.wa()} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp · ${name}`}><WhatsAppIcon /></a>}
        </div>
      </div>
      {legal.on && (
        <nav className="hw-wrap hw-foot-docs" aria-label="Legal">
          {LEGAL_SLUGS.map((s) => <Link key={s} to="/r/$slug/legal/$doc" params={{ slug, doc: s }}>{LEGAL_DOCS[s]}</Link>)}
          <button type="button" onClick={openConsent}>{t("cookies")}</button>
          {country === "CO" && <a href="https://www.sic.gov.co" target="_blank" rel="noopener noreferrer">Superintendencia de Industria y Comercio</a>}
        </nav>
      )}
      <div className="hw-wrap hw-foot-legal">
        {legal.on && legal.alcohol && country === "CO" && <p>Prohíbese el expendio de bebidas embriagantes a menores de edad (Ley 124 de 1994).</p>}
        <p>{t("footNote")}</p>
        <p>© {new Date().getFullYear()} {name} · {t("rights")} · {t("madeWith")} <a className="foot-link" href="/">MenuyApp</a></p>
      </div>
      <div className="hw-foot-big" aria-hidden>{name} · {name}</div>
    </footer>
  );
}

export function FloatCart() {
  const { count, total, setOpen } = useCart(), { t } = useLang();
  if (count === 0) return null;
  return (
    <button className="floatcart" onClick={() => { playCartToggleSound(); setOpen(true); }}>
      <ShoppingBag size={18} /> {t("viewOrder", { n: count })} · {fmt(total)}
    </button>
  );
}
