import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/templates/registry";

const missing = (urls: string[]) => urls.filter((u) => !existsSync(join(process.cwd(), "public", u)));

describe("fotos de las plantillas", () => {
  it("todos los platos de ejemplo tienen foto", () => {
    for (const t of TEMPLATES) for (const c of t.menu) for (const d of c.items) expect(d.img, `${t.id}: ${d.name}`).toBeTruthy();
  });
  it("todas las imágenes existen en public/", () => {
    const urls = TEMPLATES.flatMap((t) => [...Object.values(t.photos), ...t.menu.flatMap((c) => [c.img, ...c.items.map((d) => d.img)])]);
    expect(missing(urls.filter((u): u is string => !!u))).toEqual([]);
  });
});
