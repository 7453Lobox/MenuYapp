import { queryOptions, useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { DEFAULT_CONTENT, fillText, richParts, type TextKey } from "./content";
import { useBrand } from "./brand-context";
import { DEFAULT_LEGAL } from "./legal";
import { DEFAULT_SERVICE } from "./service";
import { getSite, type SiteInfo } from "./site.functions";

/** Used only if the site data cannot be read: the page opens with the factory texts. */
export const DEFAULT_SITE: SiteInfo = { tenant: { slug: "", name: "", country: "CO", currency: "COP", lang: "es", template: "brasa", demo: false }, design: null, designUntil: null, state: "open", title: DEFAULT_SERVICE.maintTitle, text: DEFAULT_SERVICE.maintText, content: DEFAULT_CONTENT, legal: { on: DEFAULT_LEGAL.on, alcohol: DEFAULT_LEGAL.alcohol, since: DEFAULT_LEGAL.since } };
export const siteQuery = queryOptions({ queryKey: ["site"], queryFn: () => getSite(), staleTime: 30_000 });

/** Site loaded by the restaurant's route, for titles and links. */
export const siteFrom = (matches: unknown): SiteInfo =>
  (matches as { loaderData?: { site?: SiteInfo } }[] | undefined)?.find((m) => m.loaderData?.site)?.loaderData?.site ?? DEFAULT_SITE;

/** Texts and photos in force: `t("heroLead")` fills in the brand data and `rich(…)` also draws bold and line breaks. */
export function useSiteContent() {
  const { data } = useQuery(siteQuery);
  const brand = useBrand();
  const content = (data ?? DEFAULT_SITE).content;
  const t = (k: TextKey) => fillText(content.texts[k], brand);
  return { content, t, rich: (k: TextKey) => <Rich text={t(k)} /> };
}
/** The restaurant in view: slug, country, currency, language and template. */
export const useTenant = () => (useQuery(siteQuery).data ?? DEFAULT_SITE).tenant;
/** Whether the site shows the legal pages, the cookie notice and the authorization in the order. */
export const useLegalFlags = () => (useQuery(siteQuery).data ?? DEFAULT_SITE).legal;
export function Rich({ text }: { text: string }): ReactNode {
  return richParts(text).map((p, i) => <Fragment key={i}>{p.t === "br" ? <br /> : p.t === "b" ? <b>{p.v}</b> : p.t === "em" ? <em>{p.v}</em> : p.v}</Fragment>);
}
