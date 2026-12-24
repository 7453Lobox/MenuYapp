import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Users } from "lucide-react";
import { getRoleLimits, setRoleLimits } from "@/lib/team.functions";
import { DEFAULT_ROLE_LIMITS, LIMITED_ROLES, MAX_ROLE_LIMIT, ROLE_LABEL, type RoleLimits } from "@/lib/team-rules";

/** SuperAdmin: how many accounts of each role this restaurant may create (Equipo y accesos enforces it). */
export function RoleLimitsPanel() {
  const qc = useQueryClient();
  const get = useServerFn(getRoleLimits), set = useServerFn(setRoleLimits);
  const q = useQuery({ queryKey: ["role-limits"], queryFn: () => get() });
  const [l, setL] = useState<RoleLimits>(DEFAULT_ROLE_LIMITS);
  useEffect(() => { if (q.data) setL(q.data.limits); }, [q.data]);
  const save = useMutation({
    mutationFn: () => set({ data: l }),
    onSuccess: (r) => { qc.setQueryData(["role-limits"], r); qc.invalidateQueries({ queryKey: ["team"] }); toast.success("Cuentas por rol actualizadas"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const changed = !!q.data && JSON.stringify(q.data.limits) !== JSON.stringify(l);
  return (
    <article className="sa-card">
      <h3><Users size={19} /> Cuentas por rol</h3>
      <p>Cuántas cuentas de cada rol puede crear este restaurante. Tu cuenta de SuperAdmin no cuenta.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {LIMITED_ROLES.map((r) => (
          <label key={r} className="grid gap-1 text-sm">
            <span className="font-semibold">{ROLE_LABEL[r]} <small className="font-normal text-muted-foreground">· {q.data ? `${q.data.counts[r]} en uso` : "…"}</small></span>
            <input className="adm-field" type="number" inputMode="numeric" min={0} max={MAX_ROLE_LIMIT} value={l[r]}
              onChange={(e) => setL((x) => ({ ...x, [r]: Math.max(0, Math.min(MAX_ROLE_LIMIT, Math.floor(Number(e.target.value) || 0))) }))} />
          </label>
        ))}
      </div>
      {q.data && LIMITED_ROLES.some((r) => q.data.counts[r] > l[r]) && <p className="text-sm text-destructive">Algún rol ya tiene más cuentas que el nuevo límite: las cuentas existentes siguen funcionando, pero no se podrán crear más.</p>}
      <div><button className="btn-fire sm" disabled={!changed || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : "Guardar cuentas por rol"}</button></div>
    </article>
  );
}
