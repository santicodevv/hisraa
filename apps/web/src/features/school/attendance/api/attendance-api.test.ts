import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchAttendanceCourses,
  fetchAttendanceSummary,
  fetchTeacherAttendance,
  saveTeacherAttendance,
} from "./attendance-api";
import { assignmentId, course } from "../tests/attendance-test-data";

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/lib/api/bff-client", () => ({ bffFetch: mocks.fetch }));
beforeEach(() => vi.clearAllMocks());
describe("BFF de asistencia propia", () => {
  it("consulta un rango inclusivo por asignación y propaga cancelación", () => {
    const controller = new AbortController();
    fetchAttendanceSummary(assignmentId, "2026-11-01", "2026-11-30", controller.signal);
    expect(mocks.fetch).toHaveBeenCalledWith(
      `tenant/attendance/summary?teacherAssignmentId=${assignmentId}&startDate=2026-11-01&endDate=2026-11-30`,
      { signal: controller.signal },
    );
  });
  it("consulta cursos propios para la fecha y propaga cancelación", () => {
    const controller = new AbortController();
    fetchAttendanceCourses("2026-11-30", controller.signal);
    expect(mocks.fetch).toHaveBeenCalledWith(
      "tenant/attendance/courses?attendanceDate=2026-11-30",
      { signal: controller.signal },
    );
  });
  it("selecciona la lista por asignación y fecha", () => {
    fetchTeacherAttendance(assignmentId, "2026-11-30");
    expect(mocks.fetch).toHaveBeenCalledWith(
      `tenant/attendance?teacherAssignmentId=${assignmentId}&attendanceDate=2026-11-30`,
      { signal: undefined },
    );
  });
  it("guarda la asignación de materia con CSRF sin aceptar docente ni tenant", () => {
    const payload = {
      teacherAssignmentId: assignmentId,
      sectionId: course.sectionId,
      attendanceDate: "2026-11-30",
      entries: [
        { enrollmentId: "enrollment-a", status: "Present" as const, justificationNote: null },
      ],
    };
    saveTeacherAttendance(payload, "csrf-qa");
    expect(mocks.fetch).toHaveBeenCalledWith("tenant/attendance/batch", {
      method: "POST",
      body: payload,
      csrfToken: "csrf-qa",
    });
    expect(payload).not.toHaveProperty("tenantId");
    expect(payload).not.toHaveProperty("teacherMembershipId");
  });
});
