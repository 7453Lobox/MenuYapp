import { createFileRoute } from "@tanstack/react-router";
import { Faq, Final } from "@/components/sales/Blocks";
import { Shell } from "@/components/sales/Shell";
import { faqLd, salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/preguntas")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/preguntas", title: `${d.t.faq.title} · MenuyApp`, text: d.t.faq.items.slice(0, 3).map((x) => x[0]).join(" "), crumb: d.t.nav.faq, graph: [faqLd(d.t.faq.items)] }) : {}),
  component: () => <Shell><div className="sl-first"><Faq full h1 /></div><Final /></Shell>,
});
