import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/sales/LegalPage";
import { PLATFORM_LEGAL } from "@/i18n/sales/platform-legal";
import { salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/privacidad")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/privacidad", title: `${PLATFORM_LEGAL.privacidad.title} · MenuyApp`, text: `${PLATFORM_LEGAL.privacidad.title} de MenuyApp.` }) : {}),
  component: () => <LegalPage doc="privacidad" />,
});
