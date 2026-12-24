/** Addresses and structured data of a restaurant's page, for search engines and AI assistants. */
import { brandInfo, type Brand } from "./brand";
import { country, CURRENCIES, type Currency } from "./country";
import { fromPrice, type Category } from "./menu";
import type { SiteInfo } from "./site.functions";

const env = (import.meta.env as Record<string, string | undefined>)["VITE_SITE_URL"];
/** Address of the platform: from the server settings, or the one open in the browser. */
export const origin = () => (typeof window !== "undefined" ? window.location.origin : (process.env["APP_ORIGIN"] ?? env ?? "https://menuyapp.com")).replace(/\/$/, "");
export const siteAddress = (slug: string, page = "") => `${origin()}/r/${slug}${page ? `/${page}` : ""}`;
export const absolute = (path: string) => (/^https?:/.test(path) ? path : `${origin()}${path}`);
/** `<` is escaped so no text can close the script tag. */
export const ld = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

const DAY_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const restaurant = (b: Brand, site: SiteInfo) => {
  const info = brandInfo(b), url = siteAddress(site.tenant.slug);
  return {
    "@type": "Restaurant", "@id": `${url}#restaurante`, name: b.name, slogan: b.slogan, url, hasMenu: `${url}/carta`,
    ...(b.specialty ? { servesCuisine: b.specialty } : {}), ...(b.whatsapp ? { telephone: `+${b.whatsapp}` } : {}),
    image: absolute(site.content.photos.hero), ...(b.logo ? { logo: absolute(b.logo) } : {}),
    sameAs: [info.instagram, info.facebook, info.tiktok].filter(Boolean), currenciesAccepted: site.tenant.currency,
    openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", dayOfWeek: b.days.map((d) => DAY_EN[d]), opens: b.open, closes: b.close }],
    address: { "@type": "PostalAddress", streetAddress: b.address, addressLocality: b.city, addressRegion: b.region, addressCountry: country(site.tenant.country).code },
  };
};
export const homeLd = (b: Brand, site: SiteInfo) => ld({ "@context": "https://schema.org", ...restaurant(b, site) });
export function menuLd(b: Brand, site: SiteInfo, menu: Category[]) {
  const cur = site.tenant.currency as Currency, div = 10 ** (CURRENCIES[cur]?.decimals ?? 0);
  return ld({ "@context": "https://schema.org", "@graph": [restaurant(b, site), {
    "@type": "Menu", name: `Carta de ${b.name}`, url: siteAddress(site.tenant.slug, "carta"),
    hasMenuSection: menu.map((c) => ({ "@type": "MenuSection", name: c.name, hasMenuItem: c.items.map((i) => ({
      "@type": "MenuItem", name: i.name, ...(i.desc ? { description: i.desc } : {}), ...(i.img ? { image: absolute(i.img) } : {}),
      offers: { "@type": "Offer", price: (fromPrice(i) / div).toFixed(CURRENCIES[cur]?.decimals ?? 0), priceCurrency: cur, availability: i.soldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock" },
    })) })),
  }] });
}
