import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { appClient } from "@/lib/app-client";
import { LoginForm } from "@/components/admin/LoginForm";
import { LockedScreen } from "@/components/admin/LockedScreen";
import type { LockInfo } from "@/lib/service";
import { confirmPayment, getPaymentForReview } from "@/lib/billing.functions";
import { fmt } from "@/data/menu";
import { brandFrom } from "@/lib/brand";

export const Route = createFileRoute("/admin_/confirmar")({
  ssr: false,
  validateSearch: z.object({ ref: z.string().optional() }),
  head: ({ matches }) => ({ meta: [
    { title: `Confirmar pago · ${brandFrom(matches).name}` },
    { name: "description", content: "Confirmación de pagos de la suscripción." },
    { property: "og:title", content: `Confirmar pago · ${brandFrom(matches).name}` },
    { property: "og:description", content: "Confirmación de pagos de la suscripción." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: Page,
});

function Page() {
  const [state, setState] = useState<"loading" | "in" | "out">("loading");
  const [lock, setLock] = useState<LockInfo | null>(null);
  useEffect(() => {
    appClient.auth.getUser().then(({ data }) => setState(data.user ? "in" : "out"));
    const { data: sub } = appClient.auth.onAuthStateChange((ev, s) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") setState(s ? "in" : "out"); });
    return () => sub.subscription.unsubscribe();
  }, []);
  if (state === "loading") return <main className="grid min-h-screen place-items-center text-muted-foreground">Cargando…</main>;
  if (lock) return <LockedScreen lock={lock} onBack={() => setLock(null)} />;
  return state === "in" ? <Review /> : <LoginForm onLocked={setLock} />;
}

function Review() {
  const { ref = "" } = Route.useSearch();
  const get = useServerFn(getPaymentForReview);
  const confirm = useServerFn(confirmPayment);
  const q = useQuery({ queryKey: ["review", ref], queryFn: () => get({ data: { reference: ref } }), enabled: ref.length >= 3 });
  const m = useMutation({ mutationFn: () => confirm({ data: { reference: ref } }), onSuccess: () => q.refetch() });
  const p = q.data?.allowed ? q.data.payment : null;
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6">
        <h1 className="text-xl text-[var(--amber)]">Confirmar pago</h1>
        {q.isError ? <p>No se pudo consultar el pago o no tienes permiso para revisarlo.</p> : q.isLoading ? <p className="text-muted-foreground">Cargando…</p>
          : q.data && !q.data.allowed ? <p>Solo el desarrollador puede confirmar pagos.</p>
          : !p ? <p>No se encontró el pago.</p>
          : <>
            <dl className="space-y-1 text-sm">
              <div><dt className="inline text-muted-foreground">Concepto: </dt><dd className="inline">{p.concept}</dd></div>
              <div><dt className="inline text-muted-foreground">Monto: </dt><dd className="inline font-semibold">{fmt(p.amount)}</dd></div>
              <div><dt className="inline text-muted-foreground">Método: </dt><dd className="inline">{p.method}</dd></div>
              <div><dt className="inline text-muted-foreground">Referencia: </dt><dd className="inline font-mono">{p.reference}</dd></div>
            </dl>
            {p.status === "paid" ? <p className="font-semibold text-[var(--success)]">Pago confirmado. El plan ya fue extendido.</p>
              : p.method === "wompi" ? <p>Wompi confirma este pago automáticamente.</p> : <button className="btn-fire w-full" disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending ? "Confirmando…" : "Confirmar pago"}</button>}
          </>}
        {m.isError && <p className="text-destructive">No se pudo confirmar el pago. Inténtalo de nuevo.</p>}
        <Link to="/admin" className="block text-center text-sm text-muted-foreground underline">Ir al panel</Link>
      </div>
    </main>
  );
}
