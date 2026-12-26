import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Inbox, Wallet } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { PricingPanel } from "@/components/admin/PricingPanel";
import { PromosPanel } from "@/components/admin/PromosPanel";
import { ProviderPanel } from "@/components/admin/ProviderPanel";
import { Dashboard } from "@/components/admin/super/Dashboard";
import { LogView } from "@/components/admin/super/LogView";
import { MapView, VIEWS } from "@/components/admin/super/MapView";
import { Commissions } from "@/components/admin/super/Commissions";
import { Reports } from "@/components/admin/super/Reports";
import { REPORTS, type ReportId } from "@/lib/reports";
import { Security, Users } from "@/components/admin/super/People";
import { Modules, Payments, System } from "@/components/admin/super/Platform";
import { SUPER_TABS, SuperFrame, type SuperTab } from "@/components/admin/super/Frame";
import { Restaurants } from "@/components/admin/super/Restaurants";
import { date, PLATFORM, usePlatform } from "@/components/admin/super/shared";
import { confirmPayment } from "@/lib/billing.functions";
import { filterSchema } from "@/lib/control";
import { country } from "@/lib/country";
import { fmt } from "@/lib/money";
import { platformAdmin, type LeadRow } from "@/lib/platform.functions";
import css from "@/super.css?url";

const { tz: _tz, ...FILTER } = filterSchema.shape;
const search = z.object({ tab: z.enum(SUPER_TABS).optional().catch(undefined), ref: z.string().max(80).optional().catch(undefined), ver: z.enum(VIEWS).optional().catch(undefined), src: z.enum(["cambios", "visitas"]).optional().catch(undefined), rep: z.enum(Object.keys(REPORTS) as [ReportId, ...ReportId[]]).optional().catch(undefined) })
  .and(z.object(Object.fromEntries(Object.entries(FILTER).map(([k, v]) => [k, (v as z.ZodTypeAny).optional().catch(undefined)])) as unknown as { [K in keyof typeof FILTER]: z.ZodOptional<(typeof FILTER)[K]> }));
export const Route = createFileRoute("/superadmin")({
  ssr: false, validateSearch: search,
  head: () => ({ meta: [{ title: "Super Admin · MenuyApp" }, { name: "robots", content: "noindex" }], links: [{ rel: "stylesheet", href: css }] }),
  component: Page,
});

function Page() {
  return <SuperFrame at={useAt()}><Body /></SuperFrame>;
}
function useAt(): SuperTab { const { tab, ref } = Route.useSearch(); return tab ?? (ref ? "pagos" : "dashboard"); }
function Body() {
  const { ref } = Route.useSearch(), at = useAt(), q = usePlatform();
  const wait = !q.data && (["restaurantes", "interesados", "pagos"] as SuperTab[]).includes(at);
  return wait ? <p>{q.isError ? "No se pudo cargar. Revisa tu conexión." : "Cargando…"}</p> : at === "dashboard" ? <Dashboard /> : at === "reportes" ? <Reports /> : at === "comisiones" ? <Commissions /> : at === "mapa" ? <MapView /> : at === "bitacora" ? <LogView /> : at === "restaurantes" ? <Restaurants list={q.data!.restaurants} /> : at === "usuarios" ? <Users /> : at === "interesados" ? <Leads list={q.data!.leads} />
          : at === "pagos" ? <Pending highlight={ref} /> : at === "historial" ? <Payments /> : at === "precios" ? <PricingPanel /> : at === "promos" ? <PromosPanel /> : at === "modulos" ? <Modules /> : at === "seguridad" ? <Security /> : at === "contacto" ? <ProviderPanel /> : <System />;
}

const KIND: Record<string, string> = { llave: "Llave en Mano", multi: "Multi-Sedes", ar: "3D y Realidad Aumentada", carta: "Envió su carta", duda: "Pregunta" };
const LEAD: Record<LeadRow["status"], string> = { new: "Nuevo", contacted: "Contactado", won: "Ganado", lost: "Perdido" };
function Leads({ list }: { list: LeadRow[] }) {
  const call = useServerFn(platformAdmin), qc = useQueryClient();
  const m = useMutation({ mutationFn: (d: { id: string; status: LeadRow["status"] }) => call({ data: { action: "lead", ...d } }), onSuccess: (r) => qc.setQueryData(PLATFORM, r), onError: (e) => toast.error(e.message) });
  if (!list.length) return <div className="ed-empty"><Inbox size={30} /><b>Aún no hay interesados</b><p>Aquí llegan quienes piden un diseño a medida desde la web.</p></div>;
  return <ul className="grid gap-3">{list.map((l) => { const digits = l.contact.replace(/\D/g, ""); return <li key={l.id} className="sa-card"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3>{l.name}{l.restaurant && ` · ${l.restaurant}`}</h3><p className="ed-help">{KIND[l.kind] ?? l.kind} · {country(l.country).name} · {date(l.createdAt)}</p></div>
    <select className="adm-field !w-40" aria-label={`Estado de ${l.name}`} value={l.status} onChange={(e) => m.mutate({ id: l.id, status: e.target.value as LeadRow["status"] })}>{Object.entries(LEAD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
    {l.message && <p className="whitespace-pre-wrap">{l.message}</p>}
    {l.contact.includes("@") ? <a className="btn-ghost sm w-fit" href={`mailto:${l.contact}`}>{l.contact}</a> : <a className="btn-ghost sm w-fit" href={`https://wa.me/${digits.length <= 10 ? country(l.country).dial : ""}${digits}`} target="_blank" rel="noopener noreferrer">WhatsApp {l.contact}</a>}</li>; })}</ul>;
}
function Pending({ highlight }: { highlight?: string | undefined }) {
  const q = usePlatform(), qc = useQueryClient(), confirm = useServerFn(confirmPayment), [ask, setAsk] = useState<string | null>(null);
  const m = useMutation({ mutationFn: (reference: string) => confirm({ data: { reference } }), onSuccess: () => { toast.success("Pago confirmado. El servicio ya quedó activo."); setAsk(null); void qc.invalidateQueries({ queryKey: PLATFORM }); }, onError: (e) => toast.error(e.message) });
  const list = [...(q.data?.pending ?? [])].sort((a, b) => Number(b.reference === highlight) - Number(a.reference === highlight));
  if (!list.length) return <div className="ed-empty"><Wallet size={30} /><b>No hay pagos por confirmar</b><p>Los pagos por Wompi se confirman solos.</p></div>;
  return <ul className="grid gap-3">{list.map((p) => <li key={p.reference} className={`sa-card ${p.reference === highlight ? "ring-2 ring-[var(--primary)]" : ""}`}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3>{p.restaurant} · {fmt(p.amount)}</h3><p className="ed-help">{p.concept} · {p.method === "breb" ? "Bre-B" : p.method} · {date(p.createdAt)} · {p.reference}</p></div>
    {p.method === "wompi" ? <small>Esperando a Wompi</small> : ask === p.reference ? <div className="flex items-center gap-2"><span className="text-sm">¿Ya viste el dinero en tu cuenta?</span><button type="button" className="btn-fire sm" disabled={m.isPending} onClick={() => m.mutate(p.reference)}>Sí, confirmar</button><button type="button" className="btn-ghost sm" onClick={() => setAsk(null)}>No</button></div> : <button type="button" className="btn-fire sm" onClick={() => setAsk(p.reference)}>Confirmar pago</button>}</div></li>)}</ul>;
}
