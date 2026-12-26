import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts, useRouter, useRouterState, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { CenterPage, NotFoundPage } from "@/components/app/Pages";
import { Toaster } from "@/components/ui/sonner";
import { langFromPath } from "@/i18n/path";
import { appClient } from "@/lib/app-client";
import { usePing } from "@/lib/use-ping";
import appCss from "../styles.css?url";

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => { console.error("Error de pantalla", error); }, [error]);
  return (
    <CenterPage>
      <h1>No pudimos abrir la página</h1>
      <p>Fue un problema nuestro, no tuyo. Espera un momento y vuelve a intentarlo.</p>
      <button type="button" className="btn-fire" onClick={() => { void router.invalidate(); reset(); }}>Intentar de nuevo</button>
    </CenterPage>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "MenuyApp" },
      { name: "theme-color", content: "#0E0F0D" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: "/fonts/fonts.css" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: () => <NotFoundPage />,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const restaurant = /^\/r\/[^/]+(?!\/admin)(\/|$)/.test(path) && !/^\/r\/[^/]+\/admin/.test(path);
  return (
    <html lang={langFromPath(path)} data-theme={restaurant ? "marca" : "panel"} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  usePing();
  // iPhone/iPad: Safari zooms in when a field gets focus and stays zoomed (the page looks pushed to the right).
  // maximum-scale=1 stops only that automatic zoom on iOS; pinch-to-zoom still works there. Android is left as is.
  useEffect(() => {
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (ios && meta && !meta.content.includes("maximum-scale")) meta.content = "width=device-width, initial-scale=1, maximum-scale=1";
  }, []);
  useEffect(() => {
    const { data } = appClient.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <Toaster />
    </QueryClientProvider>
  );
}
