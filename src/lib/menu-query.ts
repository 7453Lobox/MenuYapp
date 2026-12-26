import { queryOptions } from "@tanstack/react-query";
import { getMenuRows, type PublicMenu } from "@/lib/menu.functions";

/** The menu on sale, shared by the home page and the menu page. The live connection refreshes it when something changes. */
export const menuRowsQuery = queryOptions({ queryKey: ["menu-rows"], queryFn: () => getMenuRows(), staleTime: 15_000 });
export const EMPTY_MENU: PublicMenu = { menu: [], siteMode: "full", pos: { tips: false, tipOptions: [5, 10], pay: [], payData: false }, branches: [], ai: false };
