import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { ClosedPage } from "@/components/site/ClosedPage";
import { CookieConsent } from "@/components/site/CookieConsent";
import { OrderSent } from "@/components/site/OrderSent";
import { NotFoundPage } from "@/components/app/Pages";
import { LangProvider } from "@/i18n/site";
import { brandInfo } from "@/lib/brand";
import { BrandProvider } from "@/lib/brand-context";
import { setConsentRequired } from "@/lib/consent";
import { useLive } from "@/lib/live";
import { setLocal } from "@/lib/money";
import { LookFrame, LookProvider, useLook } from "@/lib/look-context";
import { siteQuery } from "@/lib/site-context";
import type { SiteInfo } from "@/lib/site.functions";
import { loadRestaurant } from "@/lib/restaurant-loader";
import { resolveLook } from "@/templates/design";
import css from "@/look.css?url";

/** Everything of one restaurant hangs from here: its brand, template, language and currency. */
export const Route = createFileRoute("/r/$slug")({
  loader: ({ context, params }) => loadRestaurant(context.queryClient, params.slug),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { brand: b, site } = loaderData, info = brandInfo(b), T = resolveLook(site.tenant.template, site.design, b).t;
    return {
      meta: [
        { title: info.title },
        { name: "author", content: b.name },
        { name: "theme-color", content: T.vars.primary },
        // Invented restaurants must not compete with real ones in search engines.
        ...(site.tenant.demo || site.tenant.test ? [{ name: "robots", content: "noindex, follow" }] : []),
      ],
      links: [{ rel: "stylesheet", href: css }, { rel: "icon", href: b.logo || "/favicon.svg" }],
    };
  },
  component: Restaurant,
  notFoundComponent: () => <NotFoundPage title="No encontramos ese restaurante" text="Revisa que la dirección esté bien escrita o escanea de nuevo el código QR de la mesa." />,
});

function Restaurant() {
  const { brand, site } = Route.useLoaderData();
  if (typeof window !== "undefined") setLocal(site.tenant);
  return (
    <BrandProvider initial={brand}>
      <LookProvider><Gate initial={site}><Outlet /></Gate></LookProvider>
    </BrandProvider>
  );
}

/** Maintenance and closed site cover the public pages. */
function Gate({ initial, children }: { initial: SiteInfo; children: ReactNode }) {
  const { editing } = useLook();
  const { data: site } = useQuery({ ...siteQuery, initialData: initial });
  const qc = useQueryClient();
  // Prices, sold-out dishes and texts change on every open phone at once; a small wait spreads the visits.
  useLive((e) => {
    if (e.type !== "menu" && e.type !== "sync") return;
    setTimeout(() => { for (const k of ["menu-rows", "site", "brand"]) void qc.invalidateQueries({ queryKey: [k] }); }, Math.random() * 500);
  });
  if (typeof window !== "undefined") setConsentRequired(site.legal.on);
  useEffect(() => { const d = document.documentElement; if (!d.dataset["theme"] || d.dataset["theme"] === "panel") d.dataset["theme"] = "marca"; }, []);
  return (
    <LangProvider initial={site.tenant.lang}>
      {site.state === "open" ? <LookFrame>{children}{!editing && <><OrderSent />{site.legal.on && <CookieConsent />}</>}</LookFrame> : <ClosedPage state={site.state} title={site.title} text={site.text} />}
    </LangProvider>
  );
}
