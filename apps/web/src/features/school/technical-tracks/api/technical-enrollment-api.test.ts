import { afterEach, describe, expect, it, vi } from "vitest";
import { technicalTracksQuery } from "./technical-tracks-api";
import {
  assignTechnicalTrack,
  availabilityQuery,
  fetchTechnicalAvailability,
} from "./technical-enrollment-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch() {
  const fetchMock = vi.fn(async () => Response.json({}));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("contratos BFF de la técnica del estudiante", () => {
  it("consulta el cupo por año y grado con GET, sin token CSRF", async () => {
    const fetchMock = stubFetch();
    await fetchTechnicalAvailability("y1", "g4");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "/api/bff/tenant/technical-tracks/availability?academicYearId=y1&gradeLevelId=g4",
    );
    expect(availabilityQuery("y1", "g4")).toContain("gradeLevelId=g4");
    expect((init.headers as Record<string, string>)["X-CSRF-Token"]).toBeUndefined();
  });

  it("asigna y quita la técnica con PUT, CSRF y sin datos de institución", async () => {
    const fetchMock = stubFetch();
    await assignTechnicalTrack("e1", "t1", "csrf");
    await assignTechnicalTrack("e1", null, "csrf");
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0]![0]).toBe("/api/bff/tenant/technical-tracks/enrollments/e1");
    expect(calls[0]![1].method).toBe("PUT");
    expect(calls[0]![1].body).toBe(JSON.stringify({ technicalTrackId: "t1" }));
    expect(calls[1]![1].body).toBe(JSON.stringify({ technicalTrackId: null }));
    expect((calls[0]![1].headers as Record<string, string>)["X-CSRF-Token"]).toBe("csrf");
    expect(String(calls[0]![1].body)).not.toMatch(/tenant/i);
  });

  it("pide la ocupación solo cuando hay año de trabajo", () => {
    const base = { search: "", page: 1, pageSize: 10 };
    expect(technicalTracksQuery(base)).toBe("page=1&pageSize=10");
    expect(technicalTracksQuery({ ...base, academicYearId: "y1" })).toBe(
      "page=1&pageSize=10&academicYearId=y1",
    );
    expect(technicalTracksQuery({ ...base, academicYearId: null })).not.toContain("academicYearId");
  });
});
