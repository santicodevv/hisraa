import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TeacherAssignmentDto } from "@/lib/api/types";
import { groupTeacherAssignments } from "../schemas/academic-view";
import { useAcademicAssignmentDirectory } from "../hooks/use-academic-assignment-directory";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { TechnicalModuleProvider } from "../../modules/technical-module-context";
import { AcademicAssignmentsDirectory } from "./academic-assignments-directory";

type PageState = {
  rows: unknown[];
  page: number;
  pages: number;
  total: number;
  status: "idle" | "loading" | "ready" | "error";
};

const mocks = vi.hoisted(() => ({
  teachers: null as PageState | null,
  calls: [] as { kind: string; options: Record<string, unknown> }[],
  setPage: vi.fn(),
  reload: vi.fn(),
}));

vi.mock("../hooks/use-teacher-assignment-groups", () => {
  const empty: PageState = { rows: [], page: 1, pages: 1, total: 0, status: "idle" };
  return {
    useTeacherAssignmentGroups: (options: Record<string, unknown>) => {
      mocks.calls.push({ kind: "teachers", options });
      return { ...(mocks.teachers ?? empty), setPage: mocks.setPage, reload: mocks.reload };
    },
  };
});

function assignment(index: number): TeacherAssignmentDto {
  return {
    id: `assignment-${index}`,
    academicYearId: "year",
    academicYearCode: "2026-2027",
    sectionId: "section",
    sectionCode: "A",
    gradeLevelName: "Primero",
    subjectId: `subject-${index}`,
    subjectCode: `MAT-${index}`,
    subjectName: `Materia ${index}`,
    teacherMembershipId: `teacher-${Math.floor(index / 2)}`,
    teacherDisplayName: `Docente ${Math.floor(index / 2)}`,
    teacherEmail: "qa@example.invalid",
    createdAtUtc: "2026-08-01T00:00:00Z",
  };
}

function state(count = 24, view = "section", year = "year") {
  const filteredAssignments = Array.from({ length: count }, (_, index) => assignment(index));
  return {
    filteredAssignments,
    assignmentView: view,
    selectedAcademicYearId: year,
    overview: {
      academicYears: [{ id: "year", code: "2026-2027" }],
      teacherAssignments: [],
      subjects: [],
    },
    refreshOverview: vi.fn(),
    teacherChange: { isSaving: false, request: vi.fn() },
    deletion: { isDeleting: false, request: vi.fn() },
    setSelectedAcademicYearId: vi.fn(),
    setAssignmentView: vi.fn(),
  } as unknown as AcademicState;
}

function list(input: AcademicState) {
  let result: ReturnType<typeof useAcademicAssignmentDirectory> | undefined;
  function Harness() {
    result = useAcademicAssignmentDirectory(input);
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  if (!result) throw new Error("Directory hook did not render.");
  return result;
}

beforeEach(() => {
  mocks.teachers = null;
  mocks.calls = [];
  mocks.setPage.mockReset();
  vi.stubGlobal("window", {
    location: {
      origin: "http://colegio-a.localhost:3000",
      href: "http://colegio-a.localhost:3000/academic/assignments",
      pathname: "/academic/assignments",
      search: "",
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

function render(
  input: AcademicState,
  { hidden = false, writable = false, canManage = false } = {},
) {
  return renderToStaticMarkup(
    createElement(
      TechnicalModuleProvider,
      { hidden, writable } as ComponentProps<typeof TechnicalModuleProvider>,
      createElement(AcademicAssignmentsDirectory, {
        state: input,
        canManage,
        csrfToken: "csrf",
        members: [],
      }),
    ),
  );
}

describe("teacher workload directory", () => {
  it("only requests teacher groups in the teacher view, with the selected year", () => {
    list(state());
    expect(mocks.calls).toContainEqual({
      kind: "teachers",
      options: expect.objectContaining({ enabled: false }),
    });

    mocks.calls = [];
    list(state(24, "teacher", "all"));
    expect(mocks.calls).toContainEqual({
      kind: "teachers",
      options: expect.objectContaining({ enabled: true, academicYearId: undefined, search: "" }),
    });
  });

  it("reports results while loading and empty only when the server says so", () => {
    mocks.teachers = { rows: [], page: 1, pages: 1, total: 0, status: "loading" };
    expect(list(state(2, "teacher")).hasResults).toBe(true);
    mocks.teachers = { rows: [], page: 1, pages: 1, total: 0, status: "ready" };
    expect(list(state(2, "teacher")).hasResults).toBe(false);
  });

  it("resets the teacher page when the year or grouping changes", () => {
    const input = state();
    const result = list(input);
    result.setAcademicYear("other-year");
    expect(input.setSelectedAcademicYearId).toHaveBeenCalledWith("other-year");
    result.setView("teacher");
    expect(input.setAssignmentView).toHaveBeenCalledWith("teacher");
    expect(mocks.setPage).toHaveBeenCalledWith(1);
    expect(mocks.setPage).toHaveBeenCalledTimes(2);
  });

  it("shows the course board in the course view", () => {
    const html = render(state());
    expect(html).toContain("Por curso");
    expect(html).toContain("Buscar curso, materia o docente");
  });

  it("renders teacher groups with their load", () => {
    const groups = groupTeacherAssignments([assignment(0), assignment(1)]);
    mocks.teachers = { rows: groups, page: 1, pages: 1, total: 1, status: "ready" };
    const html = render(state(2, "teacher"));
    expect(html).toContain("Docente 0");
    expect(html).toContain("2 materias · 1 curso");
  });

  it("offers the technical tab only with the module, and falls back to courses without it", () => {
    expect(render(state())).toContain(">Técnicas</button>");
    expect(render(state(0, "technical"))).toContain("Buscar técnica, módulo o docente");
    const hidden = render(state(0, "technical"), { hidden: true });
    expect(hidden).not.toContain("Técnicas");
    expect(hidden).toContain("Buscar curso, materia o docente");
  });

  it("lists technical classes by teacher and only edits them with the module writable", () => {
    const technical = {
      ...assignment(0),
      sectionId: null,
      sectionCode: null,
      subjectName: "Redes I",
      gradeLevelName: "4.º de Secundaria",
      technicalGroupId: "group",
      technicalTrackName: "Informática",
    };
    mocks.teachers = {
      rows: groupTeacherAssignments([technical, assignment(1)]),
      page: 1,
      pages: 1,
      total: 1,
      status: "ready",
    };
    const options = "Opciones de Redes I de Informática 4.º";
    const readOnly = render(state(0, "teacher"), { canManage: true });
    expect(readOnly).toContain("Informática 4.º");
    expect(readOnly).not.toContain(options);
    expect(readOnly).toContain("Opciones de Materia 1 de Primero A");
    expect(render(state(0, "teacher"), { canManage: true, writable: true })).toContain(options);
  });

  it("shows a retry state when the teacher page fails to load", () => {
    mocks.teachers = { rows: [], page: 1, pages: 1, total: 0, status: "error" };
    const html = render(state(2, "teacher"));
    expect(html).toContain("No se pudo cargar la carga docente");
    expect(html).toContain("Reintentar");
  });
});
