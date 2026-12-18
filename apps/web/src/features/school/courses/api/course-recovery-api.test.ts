import { beforeEach, describe, expect, it, vi } from "vitest";
import { bffFetch } from "@/lib/api/bff-client";
import { fetchCourseSubjectRecoveries, saveCourseSubjectRecovery } from "./course-recovery-api";

vi.mock("@/lib/api/bff-client", () => ({ bffFetch: vi.fn() }));

describe("course-recovery-api", () => {
  beforeEach(() => vi.clearAllMocks());

  it("consulta recuperaciones por curso y materia", async () => {
    vi.mocked(bffFetch).mockResolvedValue({ ok: true, status: 200, data: {} as never });
    await fetchCourseSubjectRecoveries("sec-1", "sub-1");
    expect(bffFetch).toHaveBeenCalledWith("tenant/courses/sec-1/subjects/sub-1/recoveries", {
      signal: undefined,
    });
  });

  it("envía completiva y extraordinaria con PUT y CSRF sin TenantId", async () => {
    vi.mocked(bffFetch).mockResolvedValue({ ok: true, status: 200, data: {} as never });
    await saveCourseSubjectRecovery(
      "sec-1",
      "sub-1",
      "enr-1",
      { completiveScore: 80, extraordinaryScore: null },
      "csrf-1",
    );
    expect(bffFetch).toHaveBeenCalledWith("tenant/courses/sec-1/subjects/sub-1/recoveries/enr-1", {
      method: "PUT",
      body: { completiveScore: 80, extraordinaryScore: null },
      csrfToken: "csrf-1",
    });
  });
});
