import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { changeAssignmentTeacher } from "./academic-api";

afterEach(() => vi.unstubAllGlobals());

describe("cambiar docente de una asignación", () => {
  it("envía PUT por BFF con CSRF, solo el nuevo docente y sin institución", async () => {
    const csrf = randomUUID();
    const id = randomUUID();
    const teacher = randomUUID();
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetcher);
    expect((await changeAssignmentTeacher(id, teacher, csrf)).ok).toBe(true);
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe(`/api/bff/tenant/academic/teacher-assignments/${id}/teacher`);
    expect(init.method).toBe("PUT");
    expect(headers.get("X-CSRF-Token")).toBe(csrf);
    expect(headers.has("X-Tenant-Id")).toBe(false);
    expect(JSON.parse(String(init.body))).toEqual({ teacherMembershipId: teacher });
  });
});
