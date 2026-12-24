import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { LeadForm } from "@/components/sales/LeadForm";
import { Shell } from "@/components/sales/Shell";
import { useSales } from "@/components/sales/context";
import { salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/llave-en-mano")({
  validateSearch: z.object({ tema: z.string().max(20).optional() }),
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/llave-en-mano", title: d.t.seo["done"]![0]!, text: d.t.seo["done"]![1]!, crumb: d.t.ways.done.name }) : {}),
  component: Page,
});
function Page() {
  const { t } = useSales(), { tema } = Route.useSearch(), d = t.done;
  return <Shell><section className="sl-top"><div className="sl-wrap sl-duo top"><div><h1>{d.title}</h1><p>{d.lead}</p><ol className="sl-line">{d.steps.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ol></div><LeadForm kind={tema} /></div></section></Shell>;
}
