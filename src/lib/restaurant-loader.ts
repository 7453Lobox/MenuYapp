import type { QueryClient } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { brandQuery } from "./brand-context";
import { setLocal } from "./money";
import { siteQuery } from "./site-context";
import { SLUG } from "./tenant";

/** Brand and settings of the restaurant in the address; the same for its page, its panel and its file in Super Admin. */
export async function loadRestaurant(qc: QueryClient, slug: string) {
  if (!SLUG.test(slug)) throw notFound();
  try {
    const [brand, site] = await Promise.all([qc.ensureQueryData(brandQuery), qc.ensureQueryData(siteQuery)]);
    if (typeof window !== "undefined") setLocal(site.tenant);
    return { brand, site };
  } catch (e) {
    if (e instanceof Error && /No se encontró el restaurante/.test(e.message)) throw notFound();
    throw e;
  }
}
