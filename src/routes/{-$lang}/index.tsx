import { createFileRoute } from "@tanstack/react-router";
import { Ar, Faq, Final, Hero, How, Modules, Niches, Roi, TemplateRail, Ways } from "@/components/sales/Blocks";
import { Prices } from "@/components/sales/Prices";
import { Shell } from "@/components/sales/Shell";
import { faqLd, salesHead } from "@/lib/sales-seo";
import { annualPrice, normalizeMode } from "@/lib/billing";

export const Route = createFileRoute("/{-$lang}/")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => {
    if (!d) return {};
    const [title, text] = d.t.seo["home"]!;
    return salesHead({ lang: d.lang, path: "/", title: title!, text: text!, graph: [
      { "@type": "SoftwareApplication", name: "MenuyApp", applicationCategory: "BusinessApplication", operatingSystem: "Web, Android, iOS", description: text, featureList: Object.values(d.t.features).map((f) => f.name),
        offers: d.data.pricing.plans.map((p) => ({ "@type": "Offer", name: d.t.price.plans[p.id]!.name, price: annualPrice(p.id, normalizeMode(p.id, "full"), false, d.data.pricing), priceCurrency: "COP" })) },
      faqLd(d.t.faq.items.slice(0, 7)),
    ] });
  },
  component: () => <Shell><Hero /><Ways /><How /><Ar /><Roi /><TemplateRail /><Modules /><Niches /><Prices /><Faq /><Final /></Shell>,
});
