import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { SalesProvider } from "@/components/sales/context";
import { isLang, type Lang } from "@/i18n/langs";
import { loadSales } from "@/i18n/sales";
import { getSales } from "@/lib/sales.functions";
import css from "../../sales.css?url";

/** Sales site: Spanish has no prefix and the other languages live under /en, /pt… */
export const Route = createFileRoute("/{-$lang}")({
  loader: async ({ params }) => {
    if (params.lang !== undefined && (!isLang(params.lang) || params.lang === "es")) throw notFound();
    const lang = (params.lang ?? "es") as Lang, [t, data] = await Promise.all([loadSales(lang), getSales()]);
    return { lang, t, data };
  },
  staleTime: Infinity,
  head: () => ({ links: [{ rel: "stylesheet", href: css }] }),
  component: () => { const d = Route.useLoaderData(); return <SalesProvider {...d}><Outlet /></SalesProvider>; },
});
