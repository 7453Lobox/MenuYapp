import { money } from "@/lib/money";
import type { Currency } from "@/lib/country";
import { newDesign, resolveLook, variant } from "@/templates/design";
import { samplePrice, templateCss, type Template } from "@/templates/registry";

/** Small live cover of a template: its photo, letters and colours, with the visitor's name and colour if there are any. */
export function MiniMenu({ t: base, style, name, primary, logo, currency = "COP", tall = false }: { t: Template; /** Variant of the template. */ style?: string | undefined; name?: string | undefined; primary?: string | undefined; logo?: string | undefined; currency?: Currency; tall?: boolean }) {
  const v = variant(style), t = v && v.tpl === base.id && v.id !== base.id ? resolveLook(base.id, newDesign(v.id)).t : base;
  const dishes = t.featured.flatMap((id) => t.menu.flatMap((c) => c.items).find((d) => d.id === id) ?? []).slice(0, tall ? 4 : 2);
  const scope = `mm-${v?.id ?? t.id}${tall ? "-l" : ""}`;
  return (
    <div className={`mm ${scope} mm-${t.hero} ${tall ? "tall" : ""}`} aria-hidden>
      <style>{templateCss(t, primary ? { primary } : {}, `.${scope}`)}</style>
      <div className="mm-top">{logo ? <img src={logo} alt="" /> : null}<b>{name || t.brand.name}</b></div>
      <div className="mm-hero"><img src={t.photos.hero} alt="" loading="lazy" /><h4>{t.brand.slogan}</h4></div>
      <div className="mm-list">{dishes.map((d) => <div key={d.id}>{d.img ? <img src={d.img} alt="" loading="lazy" /> : null}<span><b>{d.name}</b><i>{money(samplePrice(d.price, currency), currency)}</i></span><u>+</u></div>)}</div>
    </div>
  );
}
