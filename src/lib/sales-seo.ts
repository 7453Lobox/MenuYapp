import { LANG_LOCALE, LANGS, type Lang } from "@/i18n/langs";
import { localPath } from "@/i18n/path";
import { absolute, ld, origin } from "./seo";

type Page = { lang: Lang; path: string; title: string; text: string; image?: string; graph?: unknown[]; crumb?: string; noindex?: boolean };
/** Title, description, languages and structured data of a page of the sales site. */
export function salesHead({ lang, path, title, text, image = "/s/og.png", graph = [], crumb, noindex }: Page) {
  const url = absolute(localPath(lang, path)), org = `${origin()}/#organizacion`;
  const data = [
    { "@type": "Organization", "@id": org, name: "MenuYApp", url: origin(), logo: absolute("/favicon.svg"), email: "hola@menuyapp.com", parentOrganization: { "@type": "Organization", name: "Xatrix Design" }, areaServed: ["CO", "MX", "ES"] },
    { "@type": "WebPage", "@id": url, url, name: title, description: text, inLanguage: LANG_LOCALE[lang], publisher: { "@id": org } },
    ...(crumb ? [{ "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "MenuYApp", item: absolute(localPath(lang)) }, { "@type": "ListItem", position: 2, name: crumb, item: url }] }] : []),
    ...graph,
  ];
  return {
    meta: [{ title }, { name: "description", content: text }, ...(noindex ? [{ name: "robots", content: "noindex" }] : []), { property: "og:site_name", content: "MenuYApp" }, { property: "og:type", content: "website" }, { property: "og:title", content: title }, { property: "og:description", content: text }, { property: "og:url", content: url }, { property: "og:image", content: absolute(image) }, { property: "og:locale", content: LANG_LOCALE[lang].replace("-", "_") }],
    links: [{ rel: "canonical", href: url }, ...(noindex ? [] : [...LANGS.map((l) => ({ rel: "alternate", hrefLang: l, href: absolute(localPath(l, path)) })), { rel: "alternate", hrefLang: "x-default", href: absolute(path) }])],
    scripts: [{ type: "application/ld+json", children: ld({ "@context": "https://schema.org", "@graph": data }) }],
  };
}
export const faqLd = (items: string[][]) => ({ "@type": "FAQPage", mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
export const SALES_PAGES = ["/", "/caracteristicas", "/plantillas", "/menu-3d", "/llave-en-mano", "/precios", "/preguntas", "/terminos", "/privacidad", "/garantias", "/tratamiento-de-datos", "/cookies"];
