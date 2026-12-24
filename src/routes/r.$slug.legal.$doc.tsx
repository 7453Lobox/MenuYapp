import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { Cookie, Printer } from "lucide-react";
import { CartDrawer } from "@/components/site/CartDrawer";
import { LegalText } from "@/components/site/LegalText";
import { FloatCart, SiteFooter, Topbar } from "@/components/site/SiteChrome";
import { brandFrom } from "@/lib/brand";
import { useBrand } from "@/lib/brand-context";
import { CartProvider } from "@/lib/cart";
import { CONSENT_CATS, openConsent } from "@/lib/consent";
import { siteAddress } from "@/lib/seo";
import { fillLegal, isLegalSlug, LEGAL_DOCS, LEGAL_SLUGS, LEGAL_TEXTS, longDay } from "@/lib/legal";
import { getLegal } from "@/lib/legal.functions";
import { menuRowsQuery } from "@/lib/menu-query";
import { useTenant } from "@/lib/site-context";

export const Route = createFileRoute("/r/$slug/legal/$doc")({
  loader: async ({ context, params }) => {
    const { doc, slug } = params;
    if (!isLegalSlug(doc)) throw notFound();
    const [legal, menu] = await Promise.all([getLegal(), context.queryClient.ensureQueryData(menuRowsQuery).catch(() => null)]);
    if (!legal.on) throw redirect({ to: "/r/$slug", params: { slug } });
    return { doc, legal, siteMode: menu?.siteMode ?? "full" };
  },
  head: ({ matches, params }) => {
    const b = brandFrom(matches), title = isLegalSlug(params.doc) ? LEGAL_DOCS[params.doc] : "Legal", url = siteAddress(params.slug, `legal/${params.doc}`);
    return {
      meta: [
        { title: `${title} · ${b.name}` }, { name: "description", content: `${title} de ${b.name}.` },
        { property: "og:title", content: `${title} · ${b.name}` }, { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: Page,
});

function Page() {
  const { doc, legal, siteMode } = Route.useLoaderData();
  const brand = useBrand();
  const tenant = useTenant();
  const ordering = siteMode !== "landing";
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, [doc]);
  return (
    <CartProvider>
      <Topbar page="legal" ordering={ordering} menuOnly={siteMode === "menu"} />
      <main className="lg-page">
        <div className="hw-wrap lg-grid">
          <nav className="lg-nav" aria-label="Documentos legales">
            {LEGAL_SLUGS.map((s) => <Link key={s} to="/r/$slug/legal/$doc" params={{ slug: tenant.slug, doc: s }} className={s === doc ? "on" : ""} aria-current={s === doc ? "page" : undefined}>{LEGAL_DOCS[s]}</Link>)}
          </nav>
          <article className="lg-doc">
            <h1>{LEGAL_DOCS[doc]}</h1>
            <p className="lg-since">{brand.name} · Vigente desde el {longDay(legal.since)}</p>
            <LegalText base={`/r/${tenant.slug}`} text={fillLegal(legal.texts[doc] ?? LEGAL_TEXTS[doc], legal, brand, siteAddress(tenant.slug).replace(/^https?:\/\//, ""), tenant.country)} />
            {doc === "cookies" && <>
              <h2>Qué se guarda</h2>
              {CONSENT_CATS.map((c) => (
                <section key={c.id} className="lg-cat"><h3>{c.name}</h3><p>{c.help}</p>
                  <dl>{c.items.map((i) => <div key={i.key}><dt>{i.key}</dt><dd>{i.use}<small>Duración: {i.time.charAt(0).toLowerCase() + i.time.slice(1)}</small></dd></div>)}</dl>
                </section>
              ))}
            </>}
            <div className="lg-actions">
              {doc === "cookies" && <button type="button" className="btn-fire" onClick={openConsent}><Cookie size={17} /> Configurar cookies</button>}
              <button type="button" className="btn-ghost" onClick={() => window.print()}><Printer size={17} /> Imprimir o guardar PDF</button>
            </div>
          </article>
        </div>
      </main>
      <SiteFooter />
      {ordering && <FloatCart />}
      {ordering && <CartDrawer />}
    </CartProvider>
  );
}
