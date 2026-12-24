import { describe, expect, it } from "vitest";

describe("Fase 3 · credenciales cifradas", () => {
  it("round-trips with FE_SECRET_KEY and fails with another key or a tampered box", async () => {
    process.env["FE_SECRET_KEY"] = "k".repeat(40);
    const { encryptSecret, decryptSecret, secretKeyReady } = await import("@/lib/einvoice.server");
    expect(secretKeyReady()).toBe(true);
    const box = encryptSecret('{"password":"Secreta#1"}');
    expect(box).not.toContain("Secreta");
    expect(decryptSecret(box)).toBe('{"password":"Secreta#1"}');
    expect(encryptSecret("x")).not.toBe(encryptSecret("x"));
    const parts = box.split(".");
    expect(() => decryptSecret([parts[0], parts[1], parts[2], Buffer.from("zz").toString("base64")].join("."))).toThrow();
    process.env["FE_SECRET_KEY"] = "z".repeat(40);
    expect(() => decryptSecret(box)).toThrow();
    process.env["FE_SECRET_KEY"] = "";
    expect(secretKeyReady()).toBe(false);
  });
});
