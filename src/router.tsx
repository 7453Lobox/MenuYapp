import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { routeTree } from "./routeTree.gen";

type Store = { getStore(): { nonce: string } | undefined };
/** Server only: the code of this answer that authorises our scripts (Content-Security-Policy). */
const nonce = () => (globalThis as { __myTenant?: Store }).__myTenant?.getStore()?.nonce;

export const getRouter = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1 } } });
  const n = nonce();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: false,
    defaultPreloadStaleTime: 0,
    ...(n ? { ssr: { nonce: n } } : {}),
  });

  setupRouterSsrQueryIntegration({ router, queryClient, wrapQueryClient: false });
  return router;
};
