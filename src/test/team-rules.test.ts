import { describe, expect, it } from "vitest";
import { DEFAULT_ROLE_LIMITS, normalizeLimits, roleCounts, roleFull, assignableRoles, canDeliver, canEditMenu, canManage, canSetStock, canUseCaja, canUseKitchen, canVoid, canWait, visibleMembers } from "@/lib/team-rules";

describe("team access", () => {
  it("limits accounts per role (owner apart from admin), superadmin never counted", () => {
    expect(DEFAULT_ROLE_LIMITS).toEqual({ owner: 1, admin: 1, caja: 2, cocina: 1, mesero: 3, domiciliario: 3 });
    const list = [{ id: "s", role: "superadmin" as const }, { id: "o", role: "owner" as const }, { id: "a", role: "admin" as const }, { id: "c1", role: "caja" as const }, { id: "st", role: "staff" as const }];
    expect(roleCounts(list)).toEqual({ owner: 1, admin: 1, caja: 2, cocina: 0, mesero: 0, domiciliario: 0 });
    expect(roleFull("admin", list, DEFAULT_ROLE_LIMITS)).toBe(true);
    expect(roleFull("caja", list, DEFAULT_ROLE_LIMITS)).toBe(true); // the old Cocina / Caja uses a Caja place
    expect(roleFull("caja", list, DEFAULT_ROLE_LIMITS, "c1")).toBe(false); // the same cashier changing role
    expect(roleFull("cocina", list, DEFAULT_ROLE_LIMITS)).toBe(false);
    expect(roleFull("superadmin", list, DEFAULT_ROLE_LIMITS)).toBe(false);
    expect(roleFull("mesero", [1, 2, 3].map((i) => ({ id: `m${i}`, role: "mesero" as const })), DEFAULT_ROLE_LIMITS)).toBe(true);
  });
  it("limits edited by Super Admin are kept within 0-20", () => {
    expect(normalizeLimits({ caja: 5, mesero: 0, cocina: 99, admin: -1, owner: "x" })).toEqual({ owner: 1, admin: 1, caja: 5, cocina: 1, mesero: 0, domiciliario: 3 });
  });
  it("superadmin is hidden from everyone else and cannot be touched", () => {
    const list = [{ role: "superadmin" as const }, { role: "owner" as const }];
    expect(visibleMembers("owner", list)).toEqual([{ role: "owner" }]);
    expect(visibleMembers("superadmin", list)).toHaveLength(2);
    expect(canManage("owner", "superadmin")).toBe(false);
  });
  it("only superadmin can delete or change the owner", () => {
    expect(canManage("superadmin", "owner")).toBe(true);
    expect(canManage("admin", "owner")).toBe(false);
    expect(canManage("owner", "owner")).toBe(false);
  });
  it("staff only changes availability", () => {
    expect(canSetStock("staff")).toBe(true);
    expect(canEditMenu("staff")).toBe(false);
    expect(assignableRoles("staff")).toEqual([]);
  });
  it("there can only be one owner", () => {
    expect(assignableRoles("superadmin", [{ role: "owner" }])).not.toContain("owner");
    expect(assignableRoles("owner")).toEqual(["admin", "caja", "cocina", "mesero", "domiciliario"]);
    expect(assignableRoles("admin")).not.toContain("staff");
    expect(canManage("admin", "staff")).toBe(true);
  });
  it("caja, cocina and domiciliario roles", () => {
    expect(canUseCaja("caja")).toBe(true);
    expect(canUseCaja("cocina")).toBe(false);
    expect(canUseKitchen("cocina")).toBe(true);
    expect(canSetStock("domiciliario")).toBe(false);
    expect(canDeliver("domiciliario")).toBe(true);
    expect(canVoid("caja")).toBe(false);
    expect(canVoid("admin")).toBe(true);
    expect(canManage("admin", "domiciliario")).toBe(true);
  });
  it("mesero role: tables only", () => {
    expect(canWait("mesero")).toBe(true);
    expect(canWait("caja")).toBe(true);
    expect(canWait("admin")).toBe(true);
    expect(canWait("cocina")).toBe(false);
    expect(canWait("domiciliario")).toBe(false);
    expect(canUseCaja("mesero")).toBe(false);
    expect(canSetStock("mesero")).toBe(false);
    expect(canVoid("mesero")).toBe(false);
    expect(canManage("admin", "mesero")).toBe(true);
  });
});

describe("v4.2 · cashier sees only today and no QR menu", () => {
  it("only admins see other periods and the QR tab", async () => {
    const { canSeeAllPeriods, canSeeQr, canSeeDashboard } = await import("@/lib/team-rules");
    expect(canSeeDashboard("caja")).toBe(true);
    expect(canSeeAllPeriods("caja")).toBe(false);
    expect(canSeeQr("caja")).toBe(false);
    expect(canSeeAllPeriods("staff")).toBe(false);
    for (const r of ["superadmin", "owner", "admin"] as const) { expect(canSeeAllPeriods(r)).toBe(true); expect(canSeeQr(r)).toBe(true); }
  });
});
