import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTechnicalTrack,
  fetchTechnicalOptions,
  fetchTechnicalTracks,
  saveTechnicalPlan,
  technicalTracksQuery,
  updateTechnicalTrack,
} from "./technical-tracks-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch() {
  const fetchMock = vi.fn(async () => Response.json({}));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("contratos BFF de técnicas", () => {
  it("arma la consulta paginada y omite una búsqueda vacía", () => {
    expect(technicalTracksQuery({ search: "  ", page: 2, pageSize: 10 })).toBe(
      "page=2&pageSize=10",
    );
    expect(technicalTracksQuery({ search: " inf ", page: 1, pageSize: 10 })).toContain(
      "search=inf",
    );
  });

  it("lista y consulta opciones por GET sin token CSRF", async () => {
    const fetchMock = stubFetch();
    await fetchTechnicalTracks({ search: "", page: 1, pageSize: 10 });
    await fetchTechnicalOptions();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0]![0]).toBe("/api/bff/tenant/technical-tracks?page=1&pageSize=10");
    expect(calls[1]![0]).toBe("/api/bff/tenant/technical-tracks/options");
    expect((calls[0]![1].headers as Record<string, string>)["X-CSRF-Token"]).toBeUndefined();
  });

  it("las mutaciones envían CSRF y nunca un TenantId", async () => {
    const fetchMock = stubFetch();
    const body = { code: "INF", name: "Informática", capacity: null, isActive: true };
    await createTechnicalTrack(body, "csrf");
    await updateTechnicalTrack("t 1", body, "csrf");
    await saveTechnicalPlan("t1", "g4", ["s1"], "csrf");
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url, init]) => [init.method, url])).toEqual([
      ["POST", "/api/bff/tenant/technical-tracks"],
      ["PUT", "/api/bff/tenant/technical-tracks/t%201"],
      ["PUT", "/api/bff/tenant/technical-tracks/t1/grade-levels/g4/subjects"],
    ]);
    for (const [, init] of calls) {
      expect((init.headers as Record<string, string>)["X-CSRF-Token"]).toBe("csrf");
      expect(String(init.body)).not.toMatch(/tenant/i);
    }
    expect(calls[2]![1].body).toBe(JSON.stringify({ subjectIds: ["s1"] }));
  });
});
