import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { Final, Points, Shot } from "@/components/sales/Blocks";
import { MODULE_SLUGS, Shell } from "@/components/sales/Shell";
import { useSales } from "@/components/sales/context";
import { salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/caracteristicas/")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/caracteristicas", title: d.t.seo["features"]![0]!, text: d.t.seo["features"]![1]!, crumb: d.t.nav.features }) : {}),
  component: Page,
});
function Page() {
  const { t, to } = useSales();
  return <Shell><section className="sl-top"><div className="sl-wrap"><h1>{t.mods.title}</h1><p>{t.mods.lead}</p></div></section>
    <div className="sl-wrap sl-rows">{MODULE_SLUGS.map((k) => { const f = t.features[k]!; return <Reveal key={k} as="article" className="sl-row"><Shot k={k} alt={f.name} /><div><h2>{f.name}</h2><p>{f.lead}</p><Points list={f.points} /><a className="sl-link" href={to(`/caracteristicas/${k}`)}>{t.mods.more} <ArrowRight size={16} /></a></div></Reveal>; })}</div><Final /></Shell>;
}
