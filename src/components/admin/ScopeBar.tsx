import { useQueryClient } from "@tanstack/react-query";
import { Store } from "lucide-react";
import { SCOPE_COOKIE } from "@/lib/mesas";

/** Branch the panel shows. The server applies it to every order, till, kitchen, table and figure. */
export function ScopeBar({ scope }: { scope: { id: string | null; fixed: boolean; list: { id: string; name: string }[] } }) {
  const qc = useQueryClient();
  const pick = (id: string) => {
    document.cookie = `${SCOPE_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    void qc.invalidateQueries();
  };
  const name = scope.list.find((b) => b.id === scope.id)?.name;
  if (scope.fixed) return <p className="adm-scope"><span><Store size={16} /> Sede {name ?? "inactiva"}</span></p>;
  return (
    <div className="adm-scope" role="group" aria-label="Sede">
      <span><Store size={16} /> Sede</span>
      {[{ id: "", name: "Todas" }, ...scope.list].map((b) => <button key={b.id} type="button" className={`qr-seg ${(scope.id ?? "") === b.id ? "on" : ""}`} aria-pressed={(scope.id ?? "") === b.id} onClick={() => pick(b.id)}>{b.name}</button>)}
    </div>
  );
}
