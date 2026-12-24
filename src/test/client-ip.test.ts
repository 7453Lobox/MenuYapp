import { describe, expect, it } from "vitest";
import { isCloudflare, visitorIp } from "@/lib/client-ip";

describe("dirección del visitante", () => {
  it("cree a Cloudflare solo cuando de verdad llama Cloudflare", () => {
    expect(visitorIp(new Headers({ "x-real-ip": "104.16.1.1", "cf-connecting-ip": "190.1.2.3" }))).toBe("190.1.2.3");
    expect(visitorIp(new Headers({ "x-real-ip": "190.9.9.9", "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "8.8.8.8, 190.9.9.9" }))).toBe("190.9.9.9");
    expect(visitorIp(new Headers({ "x-forwarded-for": "8.8.8.8, 190.9.9.9" }))).toBe("190.9.9.9");
    expect(visitorIp(new Headers())).toBe("local");
    expect(isCloudflare("172.71.255.1")).toBe(true);
    expect(isCloudflare("172.80.0.1")).toBe(false);
    expect(isCloudflare("2606:4700::1")).toBe(true);
  });
});
