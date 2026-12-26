import { createFileRoute, Outlet } from "@tanstack/react-router";
import { NotFoundPage } from "@/components/app/Pages";
import { PanelGate } from "@/components/admin/RestaurantPanel";
import { BrandProvider } from "@/lib/brand-context";
import { setLocal } from "@/lib/money";
import { loadRestaurant } from "@/lib/restaurant-loader";
import css from "@/panel.css?url";

/** The only panel of MenuyApp. The address says which restaurant is open; the session says who may use it. */
export const Route = createFileRoute("/panel/$slug")({
  ssr: false,
  loader: ({ context, params }) => loadRestaurant(context.queryClient, params.slug),
  head: ({ loaderData: d }) => ({ meta: [{ title: `Panel${d ? ` · ${d.brand.name}` : ""} · MenuyApp` }, { name: "robots", content: "noindex" }], links: [{ rel: "stylesheet", href: css }, { rel: "icon", href: "/favicon.svg" }] }),
  component: Page,
  notFoundComponent: () => <NotFoundPage title="No encontramos ese restaurante" text="Revisa la dirección o entra desde «Ingresar» para ver los tuyos." />,
});
function Page() {
  const { brand, site } = Route.useLoaderData(), { slug } = Route.useParams();
  if (typeof window !== "undefined") setLocal(site.tenant);
  // Another restaurant is another panel: nothing of the first one stays in memory.
  return <BrandProvider key={slug} initial={brand}><PanelGate><Outlet /></PanelGate></BrandProvider>;
}
