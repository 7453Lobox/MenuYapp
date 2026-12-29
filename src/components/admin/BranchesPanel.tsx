import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, MapPin, Pencil, Plus, Store } from "lucide-react";
import { branchAdmin, type BranchAction, type BranchInput } from "@/lib/branches.functions";
import { siteAddress } from "@/lib/seo";
import { useTenant } from "@/lib/site-context";
import { ROLE_LABEL } from "@/lib/team-rules";
import { uid } from "@/lib/uid";
import { waDigits } from "@/lib/brand";

export const BRANCH_KEY = ["branches"] as const;
export const useBranches = (enabled = true) => { const call = useServerFn(branchAdmin); return useQuery({ queryKey: BRANCH_KEY, queryFn: () => call({ data: { action: "get" } }), enabled }); };

/** Plan Multi: each branch with its address, WhatsApp, QR and people. */
export function BranchesPanel({ more = "amplía tu plan en Suscripción" }: { more?: string }) {
  const q = useBranches(), qc = useQueryClient(), call = useServerFn(branchAdmin), { slug } = useTenant();
  const [f, setF] = useState<BranchInput | null>(null);
  const m = useMutation({ mutationFn: (data: BranchAction) => call({ data }), onSuccess: (r) => { qc.setQueryData(BRANCH_KEY, r); setF(null); toast.success("Sedes actualizadas"); }, onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar") });
  if (!q.data) return <section className="adm-box">{q.isError ? "No se pudieron cargar las sedes." : "Cargando…"}</section>;
  const { branches, max, people } = q.data, active = branches.filter((b) => b.active).length;
  return (
    <section className="adm-box">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl">Sedes</h2><p className="ed-help">{active} de {max} sedes activas. Para agregar más, {more}.</p></div>
        <button type="button" className="btn-fire" disabled={active >= max} onClick={() => setF({ id: uid(), name: "", address: "", whatsapp: "", active: true, sort: branches.length * 10 })}><Plus size={17} /> Agregar sede</button></div>
      {f && <form className="sa-card" onSubmit={(e) => { e.preventDefault(); m.mutate({ action: "save", branch: { ...f, whatsapp: waDigits(f.whatsapp) } }); }}>
        <div className="sa-grid">
          <label className="sa-field"><span>Nombre</span><input className="adm-field" autoFocus maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Sede Norte" /></label>
          <label className="sa-field"><span>Dirección</span><input className="adm-field" maxLength={120} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
          <label className="sa-field"><span>WhatsApp de esta sede</span><input className="adm-field" inputMode="tel" maxLength={20} value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /><small>Vacío = usa el WhatsApp principal.</small></label>
        </div>
        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Recibe pedidos</label>
        <div className="flex gap-2"><button className="btn-fire sm" disabled={m.isPending || f.name.trim().length < 2}>Guardar sede</button><button type="button" className="btn-ghost sm" onClick={() => setF(null)}>Cancelar</button></div>
      </form>}
      {!branches.length && <div className="ed-empty"><Store size={28} /><b>Agrega tu primera sede</b><p>Tus clientes eligen la sede al pedir y cada una recibe sus pedidos.</p></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        {branches.map((b) => { const link = `${siteAddress(slug, "carta")}?sede=${b.id}`; return (
          <article key={b.id} className="sa-card">
            <h3><MapPin size={18} /> {b.name}{!b.active && <small className="font-normal"> · cerrada</small>}</h3>
            <p className="ed-help">{b.address || "Sin dirección"}{b.whatsapp ? ` · +${b.whatsapp}` : ""}</p>
            <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost sm" onClick={() => setF(b)}><Pencil size={14} /> Editar</button><button type="button" className="btn-ghost sm" onClick={() => { void navigator.clipboard.writeText(link).then(() => toast.success("Enlace copiado. Úsalo para el QR de esta sede.")); }}><Copy size={14} /> Copiar enlace para su QR</button></div>
          </article>
        ); })}
      </div>
      {branches.length > 0 && <article className="sa-card"><h3>¿En qué sede trabaja cada persona?</h3><p className="ed-help">Cada quien ve solo los pedidos, mesas y caja de su sede. «Todas» ve el restaurante completo.</p>
        <ul className="grid gap-2">{people.map((p) => <li key={p.id} className="ed-cat"><div className="min-w-0 flex-1"><b>{p.name}</b><small>{ROLE_LABEL[p.role]}</small></div>
          <select className="adm-field !w-44" aria-label={`Sede de ${p.name}`} value={p.branch ?? ""} disabled={m.isPending || p.role === "owner"} onChange={(e) => m.mutate({ action: "assign", user: p.id, branch: e.target.value || null })}><option value="">Todas</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></li>)}</ul></article>}
    </section>
  );
}
