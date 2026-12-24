import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/sales/LegalPage";
import { PLATFORM_LEGAL } from "@/i18n/sales/platform-legal";
import { salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/terminos")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/terminos", title: `${PLATFORM_LEGAL.terminos.title} · MenuyApp`, text: `${PLATFORM_LEGAL.terminos.title} de MenuyApp.` }) : {}),
  component: () => <LegalPage doc="terminos" />,
});
