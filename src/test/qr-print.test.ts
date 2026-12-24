import { describe, expect, it } from "vitest";
import { sheetFileName, tableSheets } from "@/lib/qr-print";

describe("QR sheets for tables", () => {
  it("puts two tables per sheet: 20 tables are 10 sheets", () => {
    const s = tableSheets(1, 20);
    expect(s).toHaveLength(10);
    expect(s[0]).toEqual([1, 2]);
    expect(s[9]).toEqual([19, 20]);
  });
  it("an odd last table fills both halves of its sheet", () => {
    const s = tableSheets(1, 21);
    expect(s).toHaveLength(11);
    expect(s[10]).toEqual([21, 21]);
  });
  it("names files by their tables", () => {
    expect(sheetFileName([1, 2])).toBe("QR-Mesas-01-02.pdf");
    expect(sheetFileName([7, 7])).toBe("QR-Mesa-07.pdf");
  });
});
