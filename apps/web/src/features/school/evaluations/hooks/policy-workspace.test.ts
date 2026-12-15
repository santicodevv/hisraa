import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEvaluationsWorkspace } from "./use-evaluations-workspace";
import { gradingWorkspace } from "../../grading/tests/grading-test-data";
import { attendanceOverview } from "../../attendance/tests/attendance-test-data";
const mocks = vi.hoisted(() => ({ grading: vi.fn(), create: vi.fn() }));
vi.mock("../api/evaluations-api", async (original) => ({
  ...(await original<typeof import("../api/evaluations-api")>()),
  getGradingWorkspaceOverview: mocks.grading,
  createEvaluationPolicy: mocks.create,
}));
function state() {
  let result: ReturnType<typeof useEvaluationsWorkspace> | undefined;
  function Harness() {
    result = useEvaluationsWorkspace({
      view: "policies",
      csrfToken: "csrf",
      initialAcademicOverview: {
        academicYears: [
          {
            id: "year",
            code: "2026-2027",
            name: "Año",
            startDate: "2026-08-01",
            endDate: "2027-06-01",
            isClosed: false,
            sectionsCount: 1,
            createdAtUtc: "2026-08-01T00:00:00Z",
          },
        ],
        gradeLevels: [],
        sections: [
          {
            id: "foreign-section",
            academicYearId: "year",
            academicYearCode: "2026-2027",
            gradeLevelId: "grade",
            gradeLevelCode: "P1",
            gradeLevelName: "Primero",
            code: "A",
            shift: "Morning",
            capacity: 30,
            assignedSubjectsCount: 1,
            createdAtUtc: "2026-08-01T00:00:00Z",
          },
        ],
        subjects: [
          {
            id: "foreign-subject",
            code: "MAT",
            name: "Matemáticas",
            assignedSectionsCount: 1,
            isTechnical: false,
            createdAtUtc: "2026-08-01T00:00:00Z",
          },
        ],
        teacherAssignments: [],
      },
      initialAttendance: attendanceOverview(),
      initialGrading: {
        ...gradingWorkspace(),
        selectedSectionId: null,
        selectedSubjectId: null,
        gradebookRows: [],
      },
      initialReportCards: {
        selectedAcademicYearId: null,
        selectedAcademicYearName: null,
        selectedSectionId: null,
        selectedSectionLabel: null,
        selectedPeriodCode: "FINAL",
        activeEvaluationPolicyVersionId: null,
        activeEvaluationPolicyName: null,
        studentReadiness: [],
        snapshots: [],
      },
    });
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!result) throw new Error("Falta la política.");
  return result;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.grading.mockResolvedValue({ ok: true, data: { ...gradingWorkspace(), gradebookRows: [] } });
  mocks.create.mockResolvedValue({ ok: true, data: gradingWorkspace().activePolicy });
});
describe("configuración institucional sin acceder a notas ajenas", () => {
  it("la vista de políticas consulta únicamente año aunque el catálogo tenga secciones ajenas", async () => {
    await state().handleRefresh();
    expect(mocks.grading).toHaveBeenCalledWith({ academicYearId: "year" });
  });
  it("crea una política explícita de cuatro períodos sin publicación ni validación piloto automática", async () => {
    await state().handleCreateEvaluationPolicy({
      academicYearId: "year",
      policyCode: "QA-2026",
      versionNumber: 1,
      name: "Política institucional",
      minPassingScore: 65,
      notes: "Aprobada por la institución",
      isValidatedWithPilotSchool: false,
      finalCalculation: "FourPeriodArithmeticMean",
    });
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        finalCalculation: "FourPeriodArithmeticMean",
        enabledPeriods: ["P1", "P2", "P3", "P4"],
        minPassingScore: 65,
        isValidatedWithPilotSchool: false,
      }),
      "csrf",
    );
  });
});
