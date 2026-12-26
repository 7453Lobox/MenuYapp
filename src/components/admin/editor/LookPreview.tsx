import { variant, type Variant } from "@/templates/design";
/** Picture of a style, taken from its live demo. */
export function LookPreview({ v }: { v: Variant | string }) { const x = typeof v === "string" ? variant(v) : v; return x ? <img src={`/t/v/${x.id}.webp`} alt="" width={300} height={420} loading="lazy" /> : null; }
