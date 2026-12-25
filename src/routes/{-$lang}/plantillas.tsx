import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Final, TemplateCard } from "@/components/sales/Blocks";
import { Shell } from "@/components/sales/Shell";
import { useSales } from "@/components/sales/context";
import { salesHead } from "@/lib/sales-seo";
import { TEMPLATES } from "@/templates/registry";

export const Route = createFileRoute("/{-$lang}/plantillas")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/plantillas", title: d.t.seo["templates"]![0]!, text: d.t.seo["templates"]![1]!, crumb: d.t.nav.templates }) : {}),
  component: Page,
});
function Page() { const { t, to } = useSales(); return <Shell><section className="sl-top"><div className="sl-wrap"><h1>{t.tpl.title}</h1><p>{t.tpl.lead}</p></div></section><div className="sl-wrap sl-tpls">{TEMPLATES.map((x, i) => <TemplateCard key={x.id} x={x} eager={i < 3} />)}
    <aside className="sl-tpl-own"><h2>{t.done.title}</h2><p>{t.done.lead}</p><a className="btn-fire" href={to("/llave-en-mano")}>{t.hero.custom} <ArrowRight size={18} /></a></aside></div><Final /></Shell>; }
