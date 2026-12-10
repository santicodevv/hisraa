import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SchoolGradingPage } from "./grading-page";
import { SchoolFinalReviewPage } from "./final-review-page";
import { gradingCourse, gradingWorkspace } from "../grading/tests/grading-test-data";
import { finalData, finalWorkspace } from "../report-cards/tests/final-review-test-data";
const mocks = vi.hoisted(() => ({ context: vi.fn(), capabilities: vi.fn(), api: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./school-context", () => ({
  getSchoolContext: mocks.context,
  getSchoolCapabilities: mocks.capabilities,
  schoolViewKey: () => "test-view",
}));
vi.mock("@/lib/api/server-api", () => ({ serverApiFetch: mocks.api }));
vi.mock("@/components/school/school-page-access", () => ({ SchoolPageAccess: () => null }));
vi.mock("../grading/components/teacher-grading-workspace", () => ({
  TeacherGradingWorkspace: () => null,
}));
vi.mock("../report-cards/components/final-review-workspace", () => ({
  FinalReviewWorkspace: () => null,
}));
function context(permissions = ["institution.grading.read", "institution.report-cards.read"]) {
  return {
    session: { csrfToken: "csrf" },
    contextResult: { ok: true, data: { permissions } },
    rawHost: "colegio-a.localhost:3000",
    slug: "colegio-a",
  };
}
function data(
  page: ReactElement<{
    children:
      | ReactElement<{ data: { canRead: boolean; workspace: unknown; initialProblem: unknown } }>
      | false;
  }>,
) {
  if (!page.props.children) throw new Error("Falta la vista autenticada");
  return page.props.children.props.data;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.context.mockResolvedValue(context());
  mocks.capabilities.mockResolvedValue({
    ok: true,
    data: {
      modules: [
        { code: "grading", canRead: true },
        { code: "reportcards", canRead: true },
      ],
    },
  });
  mocks.api.mockImplementation(async (path: string) => ({
    ok: true,
    data: path.includes("grading/courses")
      ? [gradingCourse()]
      : path.includes("grading?")
        ? gradingWorkspace()
        : path.includes("tutored-sections")
          ? finalData().sections
          : finalWorkspace(),
  }));
});
describe("carga inicial de notas y revisión final autorizadas", () => {
  it("no consulta servicios sin sesión ni contexto institucional válido", async () => {
    mocks.context.mockResolvedValue({ ...context(), session: null, contextResult: null });
    await SchoolGradingPage();
    await SchoolFinalReviewPage();
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.capabilities).not.toHaveBeenCalled();
  });
  it("exige permiso y módulo de lectura sin usar el catálogo académico como autorización", async () => {
    mocks.context.mockResolvedValue(context(["institution.academic.read"]));
    expect(data(await SchoolGradingPage()).canRead).toBe(false);
    expect(data(await SchoolFinalReviewPage()).canRead).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });
  it("consulta solamente la carga solicitada y no envía tenant ni autor desde el navegador", async () => {
    await SchoolGradingPage({ assignmentId: "own-assignment", period: "P3" });
    expect(mocks.api).toHaveBeenCalledWith("/api/tenant/grading/courses");
    expect(mocks.api).toHaveBeenCalledWith(
      "/api/tenant/grading?teacherAssignmentId=own-assignment&periodCode=P3",
    );
    expect(mocks.api.mock.calls.some(([path]) => String(path).includes("academic/overview"))).toBe(
      false,
    );
  });
  it("las finales consultan secciones tuteladas y revisión por sección sin endpoint legacy", async () => {
    await SchoolFinalReviewPage({ sectionId: "section" });
    expect(mocks.api).toHaveBeenCalledWith("/api/tenant/report-cards/tutored-sections");
    expect(mocks.api).toHaveBeenCalledWith(
      "/api/tenant/report-cards/final-review?sectionId=section",
    );
    expect(mocks.api).not.toHaveBeenCalledWith("/api/tenant/report-cards");
  });
  it("conserva errores de autorización en vez de inventar una lista vacía exitosa", async () => {
    mocks.api.mockResolvedValue({
      ok: false,
      status: 403,
      problem: { title: "Carga no autorizada", status: 403 },
    });
    expect(data(await SchoolGradingPage({ assignmentId: "foreign" }))).toMatchObject({
      workspace: null,
      initialProblem: { status: 403 },
    });
  });
});
