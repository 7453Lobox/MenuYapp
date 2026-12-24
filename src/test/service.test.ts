import { describe, expect, it } from "vitest";
import { DEFAULT_SERVICE, effectiveMode, extendTrial, isDay, lockInfo, normalizeService, panelLocked, publicState, today } from "@/lib/service";

describe("estado del servicio", () => {
  it("sin nada guardado está activo y abierto", () => {
    expect(normalizeService(null)).toEqual(DEFAULT_SERVICE);
    expect(normalizeService({ state: "otro", until: "2026-02-31" })).toEqual(DEFAULT_SERVICE);
    expect(publicState(DEFAULT_SERVICE)).toBe("open");
    expect(lockInfo(DEFAULT_SERVICE)).toBeNull();
  });
  it("suspendido: web como Digital Esencial y panel cerrado", () => {
    const s = normalizeService({ state: "suspended", reason: "Mensualidad pendiente", until: "2027-01-10" });
    expect(panelLocked(s)).toBe(true);
    expect(publicState(s)).toBe("open");
    expect(effectiveMode(s, "pro", "full")).toBe("menu");
    expect(effectiveMode(s, "esencial", "landing")).toBe("landing");
    expect(effectiveMode(DEFAULT_SERVICE, "pro", "full")).toBe("full");
    expect(lockInfo(s)).toMatchObject({ state: "suspended", reason: "Mensualidad pendiente", until: "2027-01-10" });
    expect(lockInfo(s)!.action).not.toBe("");
  });
  it("mantenimiento solo cubre la web; cerrado manda sobre todo", () => {
    expect(publicState({ state: "active", maintenance: true })).toBe("maintenance");
    expect(panelLocked({ state: "active" })).toBe(false);
    expect(publicState({ state: "closed", maintenance: true })).toBe("closed");
    expect(panelLocked({ state: "closed" })).toBe(true);
  });
  it("la prueba suma días a la vigente o empieza hoy, en hora de Colombia", () => {
    const now = new Date("2026-12-24T03:00:00Z");
    expect(today(now)).toBe("2026-12-23");
    expect(extendTrial({ state: "active", trialEnds: "" }, 14, now)).toBe("2027-01-06");
    expect(extendTrial({ state: "trial", trialEnds: "2027-01-06" }, 7, now)).toBe("2027-01-13");
    expect(extendTrial({ state: "trial", trialEnds: "2026-12-01" }, 7, now)).toBe("2026-12-30");
    expect(isDay("2026-02-29")).toBe(false);
  });
});
