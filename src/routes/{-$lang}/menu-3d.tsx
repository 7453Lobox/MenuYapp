import { createFileRoute } from "@tanstack/react-router";
import { Ar, Final } from "@/components/sales/Blocks";
import { Shell } from "@/components/sales/Shell";
import { fill } from "@/i18n/sales";
import { useSales } from "@/components/sales/context";
import { faqLd, salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/menu-3d")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/menu-3d", title: d.t.seo["ar"]![0]!, text: d.t.seo["ar"]![1]!, crumb: d.t.nav.ar, graph: [faqLd([d.t.faq.items[6]!])] }) : {}),
  component: Page,
});
function Page() {
  const { t, data, price } = useSales(), p = t.price, [q, a] = t.faq.items[6]!;
  return <Shell><Ar full /><section className="sl-sec"><div className="sl-wrap"><div className="sl-duo flip"><h2>{q}</h2><p className="sl-big">{a}</p></div><div className="sl-addon"><div><h3>{p.arName}</h3><p>{fill(p.arText, { n: data.pricing.arDishes })}</p></div><b>{price(data.pricing.arSetup)} <small>{p.once}</small> + {price(data.pricing.modules.ar.price)} <small>/ {p.month}</small></b></div></div></section><Final /></Shell>;
}
