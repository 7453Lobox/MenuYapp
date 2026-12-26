import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { NotFoundPage } from "@/components/app/Pages";
import { CompanyPanel, SECTION_IDS } from "@/components/admin/super/CompanyPanel";
import { SuperFrame } from "@/components/admin/super/Frame";
import { BrandProvider } from "@/lib/brand-context";
import { setLocal } from "@/lib/money";
import { loadRestaurant } from "@/lib/restaurant-loader";
import css from "@/super.css?url";

/** One company inside Super Admin: what the menu used to keep in its own Super Admin lives here. */
export const Route = createFileRoute("/superadmin_/$slug")({
  ssr: false, validateSearch: z.object({ parte: z.enum(SECTION_IDS).optional().catch(undefined) }),
  loader: ({ context, params }) => loadRestaurant(context.queryClient, params.slug),
  head: ({ loaderData: d }) => ({ meta: [{ title: `${d ? `${d.brand.name} · ` : ""}Super Admin · MenuyApp` }, { name: "robots", content: "noindex" }], links: [{ rel: "stylesheet", href: css }] }),
  component: Page, notFoundComponent: () => <NotFoundPage title="No encontramos ese restaurante" text="Búscalo en Super Admin → Restaurantes." />,
});
function Page() {
  const { brand, site } = Route.useLoaderData(), { parte } = Route.useSearch(), nav = Route.useNavigate();
  if (typeof window !== "undefined") setLocal(site.tenant);
  return <SuperFrame at="restaurantes" title={brand.name}><BrandProvider initial={brand}><CompanyPanel at={parte ?? "marca"} onGo={(p) => { void nav({ search: { parte: p }, resetScroll: false }); }} /></BrandProvider></SuperFrame>;
}
