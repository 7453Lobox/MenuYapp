import { createFileRoute, redirect } from "@tanstack/react-router";
/** Old address of the panel, kept in bookmarks and printed notes: it goes to the only panel. */
export const Route = createFileRoute("/r/$slug/admin")({
  validateSearch: (s: Record<string, unknown>) => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  beforeLoad: ({ params, search }) => {
    const tab = (search as { tab?: string }).tab;
    if (tab === "super") throw redirect({ href: `/superadmin/${params.slug}` });
    throw redirect({ href: `/panel/${params.slug}${tab ? `?tab=${encodeURIComponent(tab)}` : ""}` });
  },
});
