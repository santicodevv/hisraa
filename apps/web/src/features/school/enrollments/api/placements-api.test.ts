import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { savePlacements } from "./placements-api";
import { buildCoursePlacementRequest } from "../schemas/placement-schemas";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("frontera BFF de ubicación en cursos", () => {
  it("guarda la ubicación en un solo POST con CSRF y sin tenantId", async () => {
    const fetcher = vi
      .fn()
      .mockImplementation(async () => new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    const csrfToken = randomUUID();
    const yearId = randomUUID();
    const studentId = randomUUID();
    const sectionId = randomUUID();
    await savePlacements(buildCoursePlacementRequest(yearId, sectionId, [studentId]), csrfToken);
    const call = fetcher.mock.calls[0];
    expect(call?.[0]).toBe("/api/bff/tenant/placements");
    expect(call?.[1]?.method).toBe("POST");
    expect(call?.[1]?.headers["X-CSRF-Token"]).toBe(csrfToken);
    const body = JSON.parse(call?.[1]?.body as string);
    expect(body).toEqual({ academicYearId: yearId, items: [{ studentId, sectionId }] });
    expect(body).not.toHaveProperty("tenantId");
  });
});
