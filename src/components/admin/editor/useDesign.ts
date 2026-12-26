import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { designAdmin, type DesignInput } from "@/lib/design.functions";
import { siteQuery } from "@/lib/site-context";

export const DESIGN_KEY = ["design-box"] as const;
export function useDesignBox() { const call = useServerFn(designAdmin); return useQuery({ queryKey: DESIGN_KEY, queryFn: () => call({ data: { action: "get" } }), refetchOnWindowFocus: false }); }
export function useDesignSave() {
  const call = useServerFn(designAdmin), qc = useQueryClient();
  return useMutation({ mutationFn: (data: DesignInput) => call({ data }), onSuccess: (r, d) => { qc.setQueryData(DESIGN_KEY, r); if (d.action !== "draft") void qc.invalidateQueries({ queryKey: siteQuery.queryKey }); }, onError: (e) => toast.error(e.message) });
}
