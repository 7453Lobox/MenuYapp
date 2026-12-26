import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Clock3, MapPin, MessageCircle } from "lucide-react";
import type { Category, MenuItem } from "@/lib/menu";
import { menuLd, siteAddress } from "@/lib/seo";
import { useLang, hoursText } from "@/i18n/site";
import { EMPTY_MENU, menuRowsQuery } from "@/lib/menu-query";
import { brandFrom } from "@/lib/brand";
import { fillText } from "@/lib/content";
import { minutesToClose } from "@/lib/zone";
import { useLook } from "@/lib/look-context";
import { WhatsAppIcon } from "@/components/site/WhatsAppIcon";
import { siteFrom, useSiteContent } from "@/lib/site-context";
import { useBrand } from "@/lib/brand-context";
import { CartProvider } from "@/lib/cart";
import { playClickSound } from "@/lib/sfx";
import { Carta } from "@/components/site/Carta";
import { ItemSheet } from "@/components/site/ItemSheet";
import { CartDrawer } from "@/components/site/CartDrawer";
import { FloatCart, SiteFooter, Topbar } from "@/components/site/SiteChrome";

export const Route = createFileRoute("/r/$slug/carta")({
  loader: async ({ context, params }) => {
    const d = await context.queryClient.ensureQueryData(menuRowsQuery).catch(() => EMPTY_MENU);
    // "Solo landing": there is no menu page, send visitors to the landing.
    if (d.siteMode === "landing") throw redirect({ to: "/r/$slug", params });
    return d;
  },
  head: ({ matches, loaderData }) => {
    const b = brandFrom(matches), site = siteFrom(matches), c = site.content, SITE = siteAddress(site.tenant.slug, "carta");
    return {
    meta: [
      { title: fillText(c.texts.seoMenuTitle, b) },
      { name: "description", content: fillText(c.texts.seoMenuText, b) },
      { property: "og:title", content: `Carta de ${b.name}` },
      { property: "og:description", content: "Mira la carta completa y arma tu pedido por WhatsApp." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: SITE },
    ],
    links: [{ rel: "canonical", href: SITE }],
    scripts: loaderData ? [{ type: "application/ld+json", children: menuLd(b, site, loaderData.menu) }] : [],
    };
  },
  component: Page,
});

function Page() {
  return (
    <CartProvider>
      <MenuPage />
    </CartProvider>
  );
}

/** Only in the last hour, with the restaurant's own clock. */
function Closing() {
  const { days, open, close } = useBrand(), { t } = useLang(), [left, setLeft] = useState<number | null>(null);
  useEffect(() => { const f = () => setLeft(minutesToClose({ days, open, close })); f(); const i = setInterval(f, 20_000); return () => clearInterval(i); }, [days, open, close]);
  return left != null && left > 0 && left <= 60 ? <p className="closing" role="status"><Clock3 size={15} /> {t("closingIn", { n: left })}</p> : null;
}

function MenuPage() {
  const { name, tagline, logoSrc, address, city, info, days, open, close, whatsapp } = useBrand(), look = useLook(), { content } = useSiteContent();
  const initialMenu = Route.useLoaderData();
  const { data: menuData } = useQuery({ ...menuRowsQuery, initialData: initialMenu });
  const MENU = menuData.menu;
  const { lang, t } = useLang();
  const [sel, setSel] = useState<{ item: MenuItem; cat: Category } | null>(null);

  useEffect(() => { if (!location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, []);

  return (
    <>
      <Topbar page="carta" menuOnly={menuData.siteMode === "menu"} />
      <main className="carta-page pattern">
        <header className={`carta-hero ${look.plain ? "" : `ch ch-${look.head}`}`}>
          {look.head === "cover" && <img className="ch-bg" src={content.photos.hero} alt="" fetchPriority="high" />}
          <div className="hw-wrap">
            {logoSrc && look.logo !== "none" && <img className={`ch-logo ch-logo-${look.logo}`} src={logoSrc} alt="" />}
            <h1 className="hw-h2">{look.plain ? `${t("menu")} · ${name}` : name}</h1>
            {!look.plain && tagline && <p className="ch-tag">{tagline}</p>}
            {look.show.facts && <ul className="carta-facts">
              <li><Clock3 size={15} /> {hoursText({ days, open, close }, lang).all}</li>
              {address && <li><MapPin size={15} /> {[address, city].filter(Boolean).join(", ")}</li>}
              {whatsapp && <li><a href={info.wa()} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> {info.phone}</a></li>}
            </ul>}
            {look.show.closing && <Closing />}
          </div>
        </header>
        <Carta menu={MENU} ai={menuData.ai} onOpen={(cat, item) => { if (!item.soldOut) { playClickSound(); setSel({ item, cat }); } }} />
      </main>
      <SiteFooter />
      {look.show.wa && whatsapp && <a className="ask-wa" href={info.wa()} target="_blank" rel="noopener noreferrer" aria-label={t("askWa")}><WhatsAppIcon size={26} /></a>}
      {!look.editing && <><FloatCart /><ItemSheet item={sel?.item ?? null} cat={sel?.cat ?? null} onClose={() => setSel(null)} /><CartDrawer /></>}
    </>
  );
}
