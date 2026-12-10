import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SchoolAttendancePage } from "./attendance-page";
import { assignmentId, attendanceOverview, course } from "../attendance/tests/attendance-test-data";
import type { AttendanceWorkspaceData } from "../attendance/schemas/attendance-types";

const mocks = vi.hoisted(() => ({ context: vi.fn(), capabilities: vi.fn(), api: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./school-context", () => ({
  getSchoolContext: mocks.context,
  getSchoolCapabilities: mocks.capabilities,
  schoolViewKey: () => "attendance-test-key",
}));
vi.mock("@/lib/api/server-api", () => ({ serverApiFetch: mocks.api }));
vi.mock("@/components/school/school-page-access", () => ({ SchoolPageAccess: () => null }));
vi.mock("../attendance/components/attendance-workspace", () => ({
  AttendanceWorkspace: () => null,
}));

function context(permissions = ["institution.attendance.read", "institution.attendance.record"]) {
  return {
    session: { csrfToken: "csrf-qa" },
    contextResult: { ok: true, data: { permissions } },
    rawHost: "colegio-a.localhost:3000",
    slug: "colegio-a",
  };
}
function workspace(
  page: ReactElement<{ children: ReactElement<{ data: AttendanceWorkspaceData }> | null }>,
) {
  if (!page.props.children) throw new Error("Falta el contenido de asistencia autorizado.");
  return page.props.children.props.data;
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T02:00:00Z"));
  mocks.context.mockResolvedValue(context());
  mocks.capabilities.mockResolvedValue({
    ok: true,
    data: { modules: [{ code: "attendance", canRead: true, canWrite: true }] },
  });
  mocks.api.mockImplementation(async (path: string) => ({
    ok: true,
    status: 200,
    data: path.includes("/courses?") ? [course] : attendanceOverview(),
  }));
});
afterEach(() => vi.useRealTimers());
describe("servidor del espacio propio de asistencia", () => {
  it("pasa hoy en República Dominicana separado de la fecha histórica elegida", async () => {
    const data = workspace(await SchoolAttendancePage({ attendanceDate: "2026-11-29" }));
    expect(data.today).toBe("2026-11-30");
    expect(data.attendanceDate).toBe("2026-11-29");
  });
  it("solo consulta cursos propios sin descargar estructura académica global", async () => {
    const data = workspace(await SchoolAttendancePage({ attendanceDate: "2026-11-30" }));
    expect(mocks.api).toHaveBeenCalledTimes(1);
    expect(mocks.api).toHaveBeenCalledWith(
      "/api/tenant/attendance/courses?attendanceDate=2026-11-30",
    );
    expect(data).toMatchObject({
      courses: [course],
      overview: null,
      canRead: true,
      canRecord: true,
    });
  });
  it("el detalle consulta la asignación concreta y la fecha", async () => {
    const data = workspace(
      await SchoolAttendancePage({
        teacherAssignmentId: assignmentId,
        attendanceDate: "2026-11-30",
      }),
    );
    expect(mocks.api).toHaveBeenCalledTimes(2);
    expect(mocks.api).toHaveBeenCalledWith(
      `/api/tenant/attendance?teacherAssignmentId=${assignmentId}&attendanceDate=2026-11-30`,
    );
    expect(data.overview?.selectedTeacherAssignmentId).toBe(assignmentId);
  });
  it.each(["session", "context"])(
    "no consulta capacidades ni datos sin %s válido",
    async (mode) => {
      mocks.context.mockResolvedValue(
        mode === "session"
          ? { ...context(), session: null, contextResult: null }
          : { ...context(), contextResult: { ok: false, status: 403 } },
      );
      const page = await SchoolAttendancePage();
      expect(page.props.children).toBeFalsy();
      expect(mocks.capabilities).not.toHaveBeenCalled();
      expect(mocks.api).not.toHaveBeenCalled();
    },
  );
  it("no concede asistencia por permisos de académico o administración", async () => {
    mocks.context.mockResolvedValue(
      context(["institution.academic.read", "institution.members.manage"]),
    );
    const data = workspace(await SchoolAttendancePage());
    expect(data.canRead).toBe(false);
    expect(data.canRecord).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("exige capacidad de lectura y conserva el error de autorización desconocida", async () => {
    mocks.capabilities.mockResolvedValue({
      ok: true,
      data: { modules: [{ code: "attendance", canRead: false, canWrite: false }] },
    });
    expect(workspace(await SchoolAttendancePage()).canRead).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
    const problem = { title: "Capacidades no disponibles", status: 503 };
    mocks.capabilities.mockResolvedValue({ ok: false, problem });
    const data = workspace(await SchoolAttendancePage());
    expect(data.initialProblem).toEqual(problem);
    expect(data.courses).toBeNull();
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("mantiene lectura histórica con módulo de solo consulta", async () => {
    mocks.capabilities.mockResolvedValue({
      ok: true,
      data: { modules: [{ code: "attendance", canRead: true, canWrite: false }] },
    });
    const data = workspace(await SchoolAttendancePage());
    expect(data.canRead).toBe(true);
    expect(data.canRecord).toBe(false);
    expect(mocks.api).toHaveBeenCalledTimes(1);
  });
  it("distingue cursos vacíos de una consulta fallida", async () => {
    const problem = { title: "Cursos no disponibles", status: 503 };
    mocks.api.mockResolvedValue({ ok: false, status: 503, problem });
    const data = workspace(await SchoolAttendancePage());
    expect(data.courses).toBeNull();
    expect(data.initialProblem).toEqual(problem);
  });
});
