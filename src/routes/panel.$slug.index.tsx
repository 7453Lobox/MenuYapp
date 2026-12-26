import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Panel } from "@/components/admin/RestaurantPanel";
import { TABS } from "@/components/admin/tabs";

export const Route = createFileRoute("/panel/$slug/")({
  validateSearch: z.object({ tab: z.enum(TABS).optional().catch(undefined) }),
  component: function Page() { const { tab } = Route.useSearch(); return <Panel asked={tab} />; },
});
