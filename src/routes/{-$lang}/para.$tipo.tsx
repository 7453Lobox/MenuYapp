import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Final, Points, Roi, TemplateCard } from "@/components/sales/Blocks";
import { MiniMenu } from "@/components/sales/MiniMenu";
import { NICHE_SLUGS, Shell } from "@/components/sales/Shell";
import { useSales } from "@/components/sales/context";
import { salesHead } from "@/lib/sales-seo";
import { template, type TemplateId } from "@/templates/registry";

const TPL: Record<string, TemplateId[]> = { hamburgueserias: ["brasa", "street", "mercado"], pizzerias: ["pizzeria", "bistro", "street"], sushi: ["minimal", "gourmet", "nocturno"], cafeterias: ["cafe", "mercado", "saludable"], bares: ["nocturno", "brasa", "minimal"], "comida-rapida": ["street", "brasa", "pizzeria"], saludable: ["saludable", "mercado", "cafe"], "alta-cocina": ["gourmet", "bistro", "minimal"] };
export const Route = createFileRoute("/{-$lang}/para/$tipo")({
  loader: async ({ params, parentMatchPromise }) => { if (!(NICHE_SLUGS as readonly string[]).includes(params.tipo)) throw notFound(); return { ...(await parentMatchPromise).loaderData!, k: params.tipo }; },
  head: ({ loaderData: d }) => { if (!d) return {}; const n = d.t.niche.items[d.k]!; return salesHead({ lang: d.lang, path: `/para/${d.k}`, title: `${n.name}: ${n.title} · MenuyApp`, text: n.lead, crumb: n.name }); },
  component: Page,
});
function Page() {
  const { k } = Route.useLoaderData(), { t, to, currency } = useSales(), n = t.niche.items[k]!, [first, ...rest] = TPL[k]!;
  return <Shell><section className="sl-top"><div className="sl-wrap sl-duo"><div><h1>{n.title}</h1><p>{n.lead}</p><Points list={n.points} /><div className="sl-ctas"><a className="btn-fire" href={`${to("/crear")}?plantilla=${first}`}>{t.tpl.use} <ArrowRight size={18} /></a><a className="btn-ghost" href={`/demo/${first}`} target="_blank" rel="noopener">{t.tpl.demo}</a></div></div><div className="sl-phone"><MiniMenu t={template(first)} currency={currency} tall /></div></div></section>
    <section className="sl-sec"><div className="sl-wrap"><h2>{t.tpl.title}</h2><div className="sl-tpls three">{[first!, ...rest].map((x) => <TemplateCard key={x} x={template(x)} />)}</div></div></section><Roi /><Final /></Shell>;
}
