import { createFileRoute } from "@tanstack/react-router";
import { Faq, Final } from "@/components/sales/Blocks";
import { Prices } from "@/components/sales/Prices";
import { Shell } from "@/components/sales/Shell";
import { salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/precios")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/precios", title: d.t.seo["prices"]![0]!, text: d.t.seo["prices"]![1]!, crumb: d.t.nav.prices }) : {}),
  component: () => <Shell><div className="sl-first"><Prices builder h1 /></div><Faq /><Final /></Shell>,
});
