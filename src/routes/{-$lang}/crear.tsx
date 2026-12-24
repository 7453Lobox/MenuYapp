import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Create } from "@/components/sales/Create";
import { Shell } from "@/components/sales/Shell";
import { salesHead } from "@/lib/sales-seo";

export const Route = createFileRoute("/{-$lang}/crear")({
  validateSearch: z.object({ plantilla: z.string().max(20).optional() }),
  loader: ({ parentMatchPromise }) => parentMatchPromise.then((m) => m.loaderData!),
  head: ({ loaderData: d }) => (d ? salesHead({ lang: d.lang, path: "/crear", title: `${d.t.crear.title} · MenuyApp`, text: d.t.seo["home"]![1]! }) : {}),
  component: Page,
});
function Page() { const { plantilla } = Route.useSearch(); return <Shell bare><Create template={plantilla} /></Shell>; }
