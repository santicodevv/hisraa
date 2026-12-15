import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearCoursePromotionDecision,
  fetchCoursePromotion,
  saveCoursePromotionDecision,
} from "./course-promotion-api";

function stub() {
  const fetcher = vi.fn<(...args: unknown[]) => Promise<Response>>(
    async () => new Response(null, { status: 204 }),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());

describe("API de promoción del curso", () => {
  it("consulta por BFF", async () => {
    const fetcher = stub();
    await fetchCoursePromotion("sec 1");
    expect(fetcher.mock.calls[0]?.[0]).toBe("/api/bff/tenant/courses/sec%201/promotion");
  });

  it("guarda y borra decisiones con CSRF y sin tenantId", async () => {
    const fetcher = stub();
    await saveCoursePromotionDecision("s", "e", { result: "Promoted", note: "ok" }, "csrf-1");
    await clearCoursePromotionDecision("s", "e", "csrf-1");
    const [save, clear] = fetcher.mock.calls as unknown as Array<
      [string, { method: string; headers: Record<string, string>; body?: string }]
    >;
    expect(save[0]).toBe("/api/bff/tenant/courses/s/promotion/e");
    expect(save[1].method).toBe("PUT");
    expect(save[1].headers["X-CSRF-Token"]).toBe("csrf-1");
    expect(JSON.parse(save[1].body as string)).toEqual({ result: "Promoted", note: "ok" });
    expect(clear[1].method).toBe("DELETE");
    expect(clear[1].headers["X-CSRF-Token"]).toBe("csrf-1");
  });
});
