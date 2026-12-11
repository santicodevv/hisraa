import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buildRateLimitProblemResponse,
  checkIpRateLimit,
  extractClientIp,
  resetMemoryRateLimiterForTests,
} from "./rate-limit";

vi.mock("@/lib/auth/redis", () => ({
  getRedisClient: () => {
    throw new Error("Redis unavailable in unit test");
  },
}));

describe("rate-limit por IP real", () => {
  beforeEach(() => {
    resetMemoryRateLimiterForTests();
  });

  it("fuera de Vercel usa x-real-ip y luego el primer salto de x-forwarded-for, ignorando cf-connecting-ip", () => {
    vi.stubEnv("VERCEL", "");
    expect(
      extractClientIp(
        new Headers({
          "cf-connecting-ip": "203.0.113.10",
          "x-real-ip": "198.51.100.5",
          "x-forwarded-for": "192.0.2.1, 10.0.0.1",
        }),
      ),
    ).toBe("198.51.100.5");

    expect(extractClientIp(new Headers({ "cf-connecting-ip": "203.0.113.10" }))).toBe("unknown");

    expect(extractClientIp(new Headers({ "x-forwarded-for": "192.0.2.44, 10.0.0.2" }))).toBe(
      "192.0.2.44",
    );

    expect(extractClientIp(new Headers({ "x-forwarded-for": "malicious;drop table" }))).toBe(
      "unknown",
    );
    vi.unstubAllEnvs();
  });

  it("en Vercel solo confía en x-vercel-forwarded-for y x-real-ip (cabeceras falsificadas se ignoran)", () => {
    vi.stubEnv("VERCEL", "1");
    expect(
      extractClientIp(
        new Headers({
          "cf-connecting-ip": "203.0.113.66",
          "x-forwarded-for": "203.0.113.77",
          "x-vercel-forwarded-for": "198.51.100.9",
          "x-real-ip": "198.51.100.10",
        }),
      ),
    ).toBe("198.51.100.9");

    expect(
      extractClientIp(
        new Headers({ "cf-connecting-ip": "203.0.113.66", "x-forwarded-for": "203.0.113.77" }),
      ),
    ).toBe("unknown");
    vi.unstubAllEnvs();
  });

  it("permite hasta el límite por IP y devuelve 429 con Retry-After al excederlo", async () => {
    for (let i = 0; i < 3; i += 1) {
      const allowed = await checkIpRateLimit({
        bucket: "auth-login",
        clientIp: "203.0.113.50",
        host: "colegio-a.localhost:3000",
        limit: 3,
        windowSeconds: 60,
      });
      expect(allowed.allowed).toBe(true);
    }

    const blocked = await checkIpRateLimit({
      bucket: "auth-login",
      clientIp: "203.0.113.50",
      host: "colegio-a.localhost:3000",
      limit: 3,
      windowSeconds: 60,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);

    const response = buildRateLimitProblemResponse(blocked);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeTruthy();
    expect(response.headers.get("X-RateLimit-Limit")).toBe("3");

    // Otra IP no debe verse afectada
    const otherIp = await checkIpRateLimit({
      bucket: "auth-login",
      clientIp: "203.0.113.99",
      host: "colegio-a.localhost:3000",
      limit: 3,
      windowSeconds: 60,
    });
    expect(otherIp.allowed).toBe(true);
  });
});
