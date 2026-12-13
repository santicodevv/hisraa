import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPlacementOverview, savePlacements } from "./placements-api";
import {
  buildSavePlacementsRequest,
  type PlacementOverviewDto,
} from "../schemas/placement-schemas";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stub() {
  const fetcher = vi
    .fn()
    .mockImplementation(async () => new Response(JSON.stringify({}), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

describe("frontera BFF de ubicación en cursos", () => {
  const csrfToken = randomUUID();
  const yearId = randomUUID();

  it("consulta los candidatos del año sin CSRF", async () => {
    const fetcher = stub();
    await fetchPlacementOverview(yearId);
    expect(fetcher.mock.calls[0]?.[0]).toBe(`/api/bff/tenant/placements?academicYearId=${yearId}`);
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe("GET");
  });

  it("guarda la ubicación en un solo POST con CSRF y sin tenantId", async () => {
    const fetcher = stub();
    const studentId = randomUUID();
    const sectionId = randomUUID();
    const overview = {
      academicYearId: yearId,
      candidates: [{ studentId }],
    } as unknown as PlacementOverviewDto;
    await savePlacements(
      buildSavePlacementsRequest(overview, { [studentId]: sectionId }),
      csrfToken,
    );
    const call = fetcher.mock.calls[0];
    expect(call?.[0]).toBe("/api/bff/tenant/placements");
    expect(call?.[1]?.method).toBe("POST");
    expect(call?.[1]?.headers["X-CSRF-Token"]).toBe(csrfToken);
    const body = JSON.parse(call?.[1]?.body as string);
    expect(body).toEqual({ academicYearId: yearId, items: [{ studentId, sectionId }] });
    expect(body).not.toHaveProperty("tenantId");
  });
});
