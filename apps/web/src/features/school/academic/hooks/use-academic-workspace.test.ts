import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AcademicStructureOverviewDto } from "@/lib/api/types";
import { useAcademicWorkspace, type AcademicState } from "./use-academic-workspace";

const mocks = vi.hoisted(() => ({
  createYear: vi.fn(),
  reopenYear: vi.fn(),
  stateUpdates: vi.fn(),
  createSubject: vi.fn(),
  createSection: vi.fn(),
  assignTeacher: vi.fn(),
  overview: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  transitions: [] as Promise<unknown>[],
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
}));
vi.mock("react", async (importOriginal) => {
  const original = await importOriginal<typeof import("react")>();
  return {
    ...original,
    useState: (initial: unknown) => {
      const [value, setValue] = original.useState(initial);
      return [
        value,
        (next: unknown) => {
          mocks.stateUpdates(next);
          setValue(next);
        },
      ];
    },
    useTransition: () =>
      [
        false,
        (action: () => void | Promise<void>) => {
          mocks.transitions.push(Promise.resolve(action()));
        },
      ] as const,
  };
});
vi.mock("../api/academic-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/academic-api")>()),
  createAcademicYear: mocks.createYear,
  reopenAcademicYear: mocks.reopenYear,
  createSubject: mocks.createSubject,
  createSchoolSection: mocks.createSection,
  assignTeacher: mocks.assignTeacher,
  fetchAcademicOverview: mocks.overview,
}));

const overview: AcademicStructureOverviewDto = {
  academicYears: [],
  gradeLevels: [],
  sections: [],
  subjects: [],
  teacherAssignments: [],
};
function state(initialOverview = overview) {
  let result: AcademicState | undefined;
  function Harness() {
    result = useAcademicWorkspace({
      initialOverview,
      initialProblem: null,
      csrfToken: "csrf-qa",
      canReadAcademic: true,
      overviewAvailable: true,
    });
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!result) throw new Error("Falta el estado académico de prueba.");
  result.subjectForm.setValue("code", "QA-MAT");
  result.subjectForm.setValue("name", "Materia de prueba");
  return result;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.transitions.length = 0;
  vi.stubGlobal("window", { location: { pathname: "/academic/subjects/new" } });
  mocks.createSubject.mockResolvedValue({
    ok: true,
    status: 201,
    data: { id: "materia-qa", name: "Materia de prueba" },
  });
  mocks.overview.mockResolvedValue({ ok: true, status: 200, data: overview });
});

const openYear: AcademicStructureOverviewDto["academicYears"][number] = {
  id: "0195b3c4-1111-7000-8000-000000000004",
  code: "2026-2027",
  name: "Año escolar vigente",
  startDate: "2026-08-01",
  endDate: "2027-06-30",
  isClosed: false,
  sectionsCount: 0,
  createdAtUtc: "2026-08-01T00:00:00Z",
};

describe("un único año escolar abierto", () => {
  it("avisa cuál cerrar al intentar crear otro y no abre el formulario", () => {
    const s = state({ ...overview, academicYears: [openYear] });
    s.toggleDrawer("year");
    expect(mocks.stateUpdates).toHaveBeenLastCalledWith({
      tone: "error",
      title: "Cierra el año escolar vigente",
      detail: s.yearCreationBlockedReason,
      status: 409,
    });
    expect(mocks.stateUpdates).not.toHaveBeenCalledWith("year");
  });
  it("no envía otro año aunque sus fechas sean posteriores al abierto", async () => {
    const s = state({ ...overview, academicYears: [openYear] });
    const reset = vi.spyOn(s.yearForm, "reset");
    s.yearForm.setValue("code", "2027-2028");
    s.yearForm.setValue("name", "Año escolar siguiente");
    s.yearForm.setValue("startDate", "2027-08-01");
    s.yearForm.setValue("endDate", "2028-06-30");
    await s.submitCreateYear();
    await Promise.all(mocks.transitions);
    expect(mocks.createYear).not.toHaveBeenCalled();
    expect(mocks.stateUpdates).toHaveBeenCalledWith(
      expect.objectContaining({ tone: "error", detail: s.yearCreationBlockedReason }),
    );
    expect(reset).not.toHaveBeenCalled();
  });
  it("bloquea reabrir otro año, pero permite solicitar el cierre del vigente", () => {
    const s = state({ ...overview, academicYears: [openYear] });
    s.handleToggleYearStatus("year-closed", "2025-2026", true);
    expect(mocks.stateUpdates).toHaveBeenLastCalledWith(
      expect.objectContaining({ tone: "error", detail: s.yearCreationBlockedReason }),
    );
    expect(mocks.stateUpdates).not.toHaveBeenCalledWith(
      expect.objectContaining({ id: "year-closed" }),
    );
    expect(mocks.reopenYear).not.toHaveBeenCalled();
    s.handleToggleYearStatus(openYear.id, openYear.code, false);
    expect(mocks.stateUpdates).toHaveBeenLastCalledWith({
      id: openYear.id,
      code: openYear.code,
      closed: false,
    });
  });
  it("permite crear y solicitar reapertura cuando todos los años están cerrados", () => {
    const closedYear = { ...openYear, isClosed: true };
    const s = state({ ...overview, academicYears: [closedYear] });
    expect(s.yearCreationBlockedReason).toBeNull();
    s.toggleDrawer("year");
    expect(mocks.stateUpdates).toHaveBeenLastCalledWith("year");
    s.handleToggleYearStatus(closedYear.id, closedYear.code, true);
    expect(mocks.stateUpdates).toHaveBeenLastCalledWith({
      id: closedYear.id,
      code: closedYear.code,
      closed: true,
    });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("guardado académico y salida del panel", () => {
  it("notifica la sección duplicada y conserva los datos para corregirla", async () => {
    const s = state();
    const values = {
      academicYearId: openYear.id,
      gradeLevelId: "0195b3c4-1111-7000-8000-000000000001",
      code: "A",
      shift: "Morning" as const,
      capacity: 30,
    };
    s.sectionForm.setValue("academicYearId", values.academicYearId);
    s.sectionForm.setValue("gradeLevelId", values.gradeLevelId);
    s.sectionForm.setValue("code", values.code);
    s.sectionForm.setValue("shift", values.shift);
    s.sectionForm.setValue("capacity", values.capacity);
    const exit = vi.fn().mockResolvedValue(true);
    s.registerRecordPanelExit(exit);
    const reset = vi.spyOn(s.sectionForm, "reset");
    const problem = {
      title: "Section.DuplicateCode",
      detail: "Ya existe una sección A para este grado y año escolar.",
      status: 409,
    };
    mocks.createSection.mockResolvedValue({ ok: false, status: 409, problem });

    await s.submitCreateSection();
    await Promise.all(mocks.transitions);

    expect(mocks.createSection).toHaveBeenCalledWith(values, "csrf-qa");
    expect(mocks.stateUpdates).toHaveBeenCalledWith({ tone: "error", ...problem });
    expect(exit).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
    expect(mocks.overview).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
  it("conserva el formulario de asignación cuando el servidor informa docente duplicado", async () => {
    const s = state();
    const values = {
      sectionId: "0195b3c4-1111-7000-8000-000000000001",
      subjectId: "0195b3c4-1111-7000-8000-000000000002",
      teacherMembershipId: "0195b3c4-1111-7000-8000-000000000003",
      weeklyHours: 4,
    };
    s.assignmentForm.setValue("sectionId", values.sectionId);
    s.assignmentForm.setValue("subjectId", values.subjectId);
    s.assignmentForm.setValue("teacherMembershipId", values.teacherMembershipId);
    s.assignmentForm.setValue("weeklyHours", values.weeklyHours);
    const exit = vi.fn().mockResolvedValue(true);
    s.registerRecordPanelExit(exit);
    const reset = vi.spyOn(s.assignmentForm, "reset");
    mocks.assignTeacher.mockResolvedValue({
      ok: false,
      status: 409,
      problem: {
        title: "TeacherAssignment.Duplicate",
        status: 409,
        detail: "Este docente ya tiene asignada esta materia en la sección.",
      },
    });
    await s.submitAssignTeacher();
    await Promise.all(mocks.transitions);
    expect(mocks.assignTeacher).toHaveBeenCalledTimes(1);
    expect(mocks.assignTeacher).toHaveBeenCalledWith(values, "csrf-qa");
    expect(exit).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
    expect(mocks.overview).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
  it("espera la salida antes de reiniciar la materia, consultar datos y navegar", async () => {
    const s = state();
    const order: string[] = [];
    let finish!: (completed: boolean) => void;
    const exit = vi.fn(() => {
      order.push("exit");
      return new Promise<boolean>((resolve) => {
        finish = resolve;
      });
    });
    s.registerRecordPanelExit(exit);
    const reset = vi.spyOn(s.subjectForm, "reset").mockImplementation(() => {
      order.push("reset");
    });
    mocks.overview.mockImplementation(async () => {
      order.push("refresh");
      return { ok: true, data: overview };
    });
    mocks.replace.mockImplementation(() => {
      order.push("route");
    });
    await s.submitCreateSubject();
    expect(mocks.createSubject).toHaveBeenCalledWith(
      { code: "QA-MAT", name: "Materia de prueba" },
      "csrf-qa",
    );
    expect(exit).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
    expect(mocks.overview).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    finish(true);
    await Promise.all(mocks.transitions);
    expect(order).toEqual(["exit", "reset", "refresh", "route"]);
    expect(mocks.replace).toHaveBeenCalledWith("/academic/subjects");
  });
  it("mantiene el formulario y no solicita salida si la API rechaza la materia", async () => {
    const s = state();
    const exit = vi.fn().mockResolvedValue(true);
    s.registerRecordPanelExit(exit);
    const reset = vi.spyOn(s.subjectForm, "reset");
    mocks.createSubject.mockResolvedValue({
      ok: false,
      status: 409,
      problem: { title: "Código duplicado", status: 409 },
    });
    await s.submitCreateSubject();
    await Promise.all(mocks.transitions);
    expect(exit).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
    expect(mocks.createSubject).toHaveBeenCalledWith(
      { code: "QA-MAT", name: "Materia de prueba" },
      "csrf-qa",
    );
    expect(mocks.overview).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
  it("no reinicia ni navega si el panel fue desmontado durante la salida", async () => {
    const s = state();
    s.registerRecordPanelExit(async () => false);
    const reset = vi.spyOn(s.subjectForm, "reset");
    await s.submitCreateSubject();
    await Promise.all(mocks.transitions);
    expect(reset).not.toHaveBeenCalled();
    expect(mocks.overview).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});
