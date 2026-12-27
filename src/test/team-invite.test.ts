import { expect, it } from "vitest";
import { panelAddress, teamInvite } from "@/lib/team-invite";

it("el acceso lleva link, correo y rol, y manda la contraseña por aparte", () => {
  const url = panelAddress("lena"); expect(url).toMatch(/\/panel\/lena$/);
  const t = teamInvite({ restaurant: "Leña", url, who: { name: "Ana Ruiz", email: "ana@example.com", role: "Caja" } });
  for (const x of ["Hola, Ana.", url, "ana@example.com", "Caja", "aparte"]) expect(t).toContain(x);
  expect(teamInvite({ restaurant: "Leña", url })).toContain(url);
});
