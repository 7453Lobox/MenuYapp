import { describe, expect, it } from "vitest";
import { resolveQrUrl, QR_FOREIGN_MSG, tableFromParam, tableUrl } from "@/lib/qr-url";

describe("resolveQrUrl", () => {
  it("defaults to the menu page", () => {
    expect(resolveQrUrl("")).toEqual({ ok: true, url: "https://happywok.xatrix.co/carta" });
  });
  it("accepts a section of the same page", () => {
    expect(resolveQrUrl("https://happywok.xatrix.co/#carta")).toEqual({ ok: true, url: "https://happywok.xatrix.co/#carta" });
  });
  it("accepts a path without the domain", () => {
    expect(resolveQrUrl("#carta")).toEqual({ ok: true, url: "https://happywok.xatrix.co/#carta" });
  });
  it("rejects another website", () => {
    expect(resolveQrUrl("https://google.com")).toEqual({ ok: false, error: QR_FOREIGN_MSG });
    expect(resolveQrUrl("happywok.xatrix.co.evil.com")).toEqual({ ok: false, error: QR_FOREIGN_MSG });
  });
});

describe("table QR", () => {
  it("adds the table to the link", () => {
    expect(tableUrl("https://happywok.xatrix.co/carta", 5)).toBe("https://happywok.xatrix.co/carta?mesa=5");
    expect(tableUrl("https://happywok.xatrix.co/carta#cat-arroces", 12)).toBe("https://happywok.xatrix.co/carta?mesa=12#cat-arroces");
  });
  it("reads only valid table numbers", () => {
    expect(tableFromParam("5")).toBe("5");
    expect(tableFromParam("05")).toBe("5");
    expect(tableFromParam("0")).toBeNull();
    expect(tableFromParam("abc")).toBeNull();
    expect(tableFromParam("123")).toBeNull();
    expect(tableFromParam(null)).toBeNull();
  });
});

describe("uid", () => {
  it("makes a v4 UUID even without crypto.randomUUID (plain http)", async () => {
    const { uid } = await import("@/lib/uid");
    const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(uid()).toMatch(re);
    const orig = crypto.randomUUID;
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try { expect(uid()).toMatch(re); expect(uid()).not.toBe(uid()); } finally { Object.defineProperty(crypto, "randomUUID", { value: orig, configurable: true }); }
  });
});
