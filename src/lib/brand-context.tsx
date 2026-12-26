import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getBrand } from "./brand.functions";
import { brandInfo, DEFAULT_BRAND, setCurrentBrand, type Brand } from "./brand";

export const brandQuery = queryOptions({ queryKey: ["brand"], queryFn: () => getBrand(), staleTime: 60_000 });

const make = (b: Brand) => ({ ...b, logoSrc: b.logo, info: brandInfo(b) });
const Ctx = createContext(make(DEFAULT_BRAND));
/** Restaurant brand in force: `useBrand().name`, `.logoSrc`, `.info.hours`… */
export const useBrand = () => useContext(Ctx);

export function BrandProvider({ initial, children }: { initial: Brand; children: ReactNode }) {
  const { data } = useQuery({ ...brandQuery, initialData: initial });
  const value = useMemo(() => make(data), [data]);
  useEffect(() => { setCurrentBrand(data); }, [data]);
  return (
    <Ctx.Provider value={value}>{children}</Ctx.Provider>
  );
}
