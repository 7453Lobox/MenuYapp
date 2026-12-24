import { createFileRoute, notFound, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { ClosedPage } from "@/components/site/ClosedPage";
import { CookieConsent } from "@/components/site/CookieConsent";
import { OrderSent } from "@/components/site/OrderSent";
import { NotFoundPage } from "@/components/app/Pages";
import { LangProvider } from "@/i18n/site";
import { brandInfo } from "@/lib/brand";
import { BrandProvider, brandQuery } from "@/lib/brand-context";
import { setConsentRequired } from "@/lib/consent";
import { useLive } from "@/lib/live";
import { setLocal } from "@/lib/money";
import { siteQuery } from "@/lib/site-context";
import type { SiteInfo } from "@/lib/site.functions";
import { SLUG } from "@/lib/tenant";
import { template } from "@/templates/registry";

/** Everything of one restaurant hangs from here: its brand, template, language and currency. */
export const Route = createFileRoute("/r/$slug")({
  loader: async ({ context, params }) => {
    if (!SLUG.test(params.slug)) throw notFound();
    try {
      const [brand, site] = await Promise.all([context.queryClient.ensureQueryData(brandQuery), context.queryClient.ensureQueryData(siteQuery)]);
      if (typeof window !== "undefined") setLocal(site.tenant);
      return { brand, site };
    } catch (e) {
      if (e instanceof Error && /No se encontró el restaurante/.test(e.message)) throw notFound();
      throw e;
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { brand: b, site } = loaderData, info = brandInfo(b), T = template(site.tenant.template);
    return {
      meta: [
        { title: info.title },
        { name: "author", content: b.name },
        { name: "theme-color", content: b.primary || T.vars.primary },
        // Invented restaurants must not compete with real ones in search engines.
        ...(site.tenant.demo ? [{ name: "robots", content: "noindex, follow" }] : []),
      ],
      links: [{ rel: "icon", href: b.logo || "/favicon.svg" }],
    };
  },
  component: Restaurant,
  notFoundComponent: () => <NotFoundPage title="No encontramos ese restaurante" text="Revisa que la dirección esté bien escrita o escanea de nuevo el código QR de la mesa." />,
});

function Restaurant() {
  const { brand, site } = Route.useLoaderData();
  if (typeof window !== "undefined") setLocal(site.tenant);
  return (
    <BrandProvider initial={brand} template={site.tenant.template}>
      <Gate initial={site}><Outlet /></Gate>
    </BrandProvider>
  );
}

/** Maintenance and closed site cover the public pages; the panel stays reachable. */
function Gate({ initial, children }: { initial: SiteInfo; children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const admin = /^\/r\/[^/]+\/admin(\/|$)/.test(path);
  const { data: site } = useQuery({ ...siteQuery, initialData: initial });
  const qc = useQueryClient();
  // Prices, sold-out dishes and texts change on every open phone at once; a small wait spreads the visits.
  useLive((e) => {
    if (e.type !== "menu" && e.type !== "sync") return;
    setTimeout(() => { for (const k of ["menu-rows", "site", "brand"]) void qc.invalidateQueries({ queryKey: [k] }); }, Math.random() * 500);
  }, { on: !admin });
  if (typeof window !== "undefined") setConsentRequired(site.legal.on);
  useEffect(() => { if (admin) return; const d = document.documentElement; if (!d.dataset["theme"] || d.dataset["theme"] === "panel") d.dataset["theme"] = "marca"; }, [admin]);
  if (admin) return children;
  return (
    <LangProvider initial={site.tenant.lang}>
      {site.state === "open" ? <>{children}<OrderSent />{site.legal.on && <CookieConsent />}</> : <ClosedPage state={site.state} title={site.title} text={site.text} />}
    </LangProvider>
  );
}
