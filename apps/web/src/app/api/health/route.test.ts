import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

vi.mock("@/lib/auth/redis", () => ({
  getRedisClient: () => ({
    ping: vi.fn().mockResolvedValue("PONG"),
  }),
}));

import { GET } from "./route";

describe("GET /api/health y exclusión en proxy", () => {
  it("responde 200 en liveness sin depender de Redis ni del Host", async () => {
    const req = new NextRequest("http://127.0.0.1:3000/api/health");
    const proxyRes = proxy(req);
    expect(proxyRes.status).toBe(200);

    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; service: string };
    expect(body.status).toBe("ok");
    expect(body.service).toBe("knorooms-web");
  });

  it("verifica Redis cuando check=ready", async () => {
    const req = new NextRequest("http://127.0.0.1:3000/api/health?check=ready");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { redis: string };
    expect(body.redis).toBe("ok");
  });
});
