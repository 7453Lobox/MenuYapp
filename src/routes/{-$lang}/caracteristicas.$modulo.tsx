import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Final, Points, Shot } from "@/components/sales/Blocks";
import { MODULE_SLUGS, Shell } from "@/components/sales/Shell";
import { useSales } from "@/components/sales/context";
import type { ModuleKey } from "@/lib/billing";
import { salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/caracteristicas/$modulo")({
  loader: async ({ params, parentMatchPromise }) => { if (!(MODULE_SLUGS as readonly string[]).includes(params.modulo)) throw notFound(); return { ...(await parentMatchPromise).loaderData!, k: params.modulo }; },
  head: ({ loaderData: d }) => { if (!d) return {}; const f = d.t.features[d.k]!; return salesHead({ lang: d.lang, path: `/caracteristicas/${d.k}`, title: `${f.name}: ${f.title} · MenuyApp`, text: f.lead, image: `/s/${d.k}.webp`, crumb: f.name }); },
  component: Page,
});
const KEY: Record<string, ModuleKey> = { caja: "caja", cocina: "cocina", mesero: "mesero", domicilios: "domicilios", factura: "facturacion" };
function Page() {
  const { k } = Route.useLoaderData(), { t, to, data, price } = useSales(), f = t.features[k]!, m = KEY[k] && data.pricing.modules[KEY[k]!];
  const others = MODULE_SLUGS.filter((x) => x !== k).slice(0, 8);
  return <Shell><section className="sl-top"><div className="sl-wrap sl-duo"><div><h1>{f.title}</h1><p>{f.lead}</p><div className="sl-ctas"><a className="btn-fire" href={to("/crear")}>{t.price.start} <ArrowRight size={18} /></a><a className="btn-ghost" href={`${to("/precios")}#arma-tu-plan`}>{t.price.build}</a></div>
    {m && <small>{m.soon ? t.mods.soon : `${price(m.price)} / ${t.price.month}`}</small>}</div><Shot k={k} alt={f.name} /></div></section>
    <section className="sl-sec"><div className="sl-wrap sl-duo flip"><h2>{f.name}</h2><Points list={f.points} /></div></section>
    <section className="sl-sec tight"><div className="sl-wrap"><h2>{t.mods.all}</h2><div className="sl-tags">{others.map((x) => <a key={x} href={to(`/caracteristicas/${x}`)}>{t.features[x]!.name}</a>)}</div></div></section><Final /></Shell>;
}
