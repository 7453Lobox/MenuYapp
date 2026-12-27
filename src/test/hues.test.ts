import { expect, it } from "vitest";
import { fillDates, hueAt } from "@/lib/hues";
it("los días y meses sin ventas cuentan como cero", () => {
  expect(fillDates([{ k: "2026-02-27", v: 5 }, { k: "2026-03-02", v: 1 }], 0).map((x) => x.v)).toEqual([5, 0, 0, 1]);
  expect(fillDates([{ k: "2026-11", v: 2 }], 0, "2026-10-05", "2027-01-20").map((x) => x.k)).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
  expect(fillDates([], 0)).toEqual([]);
});
it("un color no se repite en la misma lista", () => { const six = Array.from({ length: 6 }, (_, i) => hueAt(i)); expect(new Set(six).size).toBe(6); expect(hueAt(6)).toBe("gray"); });
