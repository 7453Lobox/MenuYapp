import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/sales/LegalPage";
import { PLATFORM_LEGAL } from "@/i18n/sales/platform-legal";
import { salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/cookies")({
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/cookies", title: `${PLATFORM_LEGAL.cookies.title} · MenuYApp`, text: `${PLATFORM_LEGAL.cookies.title} de MenuYApp.` }) : {}),
  component: () => <LegalPage doc="cookies" />,
});
