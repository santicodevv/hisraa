import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TeacherAssignmentDto } from "@/lib/api/types";
import { groupTeacherAssignments } from "../schemas/academic-view";
import { useAcademicAssignmentDirectory } from "../hooks/use-academic-assignment-directory";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { AcademicAssignmentsDirectory } from "./academic-assignments-directory";

type PageState = {
  rows: unknown[];
  page: number;
  pages: number;
  total: number;
  status: "idle" | "loading" | "ready" | "error";
};

const mocks = vi.hoisted(() => ({
  assignments: null as PageState | null,
  teachers: null as PageState | null,
  calls: [] as { kind: string; options: Record<string, unknown> }[],
  setPage: vi.fn(),
  reload: vi.fn(),
}));

vi.mock("../hooks/use-teacher-assignment-groups", () => {
  const empty: PageState = { rows: [], page: 1, pages: 1, total: 0, status: "idle" };
  const hook = (kind: "assignments" | "teachers") => (options: Record<string, unknown>) => {
    mocks.calls.push({ kind, options });
    return { ...(mocks[kind] ?? empty), setPage: mocks.setPage, reload: mocks.reload };
  };
  return {
    useTeacherAssignmentsPage: hook("assignments"),
    useTeacherAssignmentGroups: hook("teachers"),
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
    overview: { academicYears: [{ id: "year", code: "2026-2027" }], teacherAssignments: [] },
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
  mocks.assignments = null;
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

describe("teacher workload pagination", () => {
  it("only requests the active view from the API with the selected year", () => {
    const sectionView = list(state());
    expect(sectionView.pagination).toBe(sectionView.assignments);
    expect(mocks.calls).toContainEqual({
      kind: "assignments",
      options: expect.objectContaining({ enabled: true, academicYearId: "year", search: "" }),
    });
    expect(mocks.calls).toContainEqual({
      kind: "teachers",
      options: expect.objectContaining({ enabled: false }),
    });

    mocks.calls = [];
    const teacherView = list(state(24, "teacher", "all"));
    expect(teacherView.pagination).toBe(teacherView.teachers);
    expect(mocks.calls).toContainEqual({
      kind: "teachers",
      options: expect.objectContaining({ enabled: true, academicYearId: undefined }),
    });
  });

  it("reports results while loading and empty only when the server says so", () => {
    mocks.assignments = { rows: [], page: 1, pages: 1, total: 0, status: "loading" };
    expect(list(state()).hasResults).toBe(true);
    mocks.assignments = { rows: [], page: 1, pages: 1, total: 0, status: "ready" };
    expect(list(state()).hasResults).toBe(false);
  });

  it("resets both views to the first page when the year or grouping changes", () => {
    const input = state();
    const result = list(input);
    result.setAcademicYear("other-year");
    expect(input.setSelectedAcademicYearId).toHaveBeenCalledWith("other-year");
    result.setView("teacher");
    expect(input.setAssignmentView).toHaveBeenCalledWith("teacher");
    expect(mocks.setPage).toHaveBeenCalledWith(1);
    expect(mocks.setPage).toHaveBeenCalledTimes(4);
  });

  it("renders the same server page on desktop and mobile with shared controls", () => {
    const rows = Array.from({ length: 9 }, (_, index) => assignment(index + 10));
    mocks.assignments = { rows, page: 2, pages: 2, total: 19, status: "ready" };
    const html = renderToStaticMarkup(
      createElement(AcademicAssignmentsDirectory, { state: state(19), canManage: false }),
    );
    expect(html.match(/<tbody[^>]*>[\s\S]*?<\/tbody>/)?.[0].match(/<tr/g)).toHaveLength(9);
    expect(html.match(/<li /g)).toHaveLength(9);
    expect(html).toContain("Materia 18");
    expect(html).toContain("Anterior");
    expect(html).toContain("Siguiente");
    expect(html).toContain("Página 2 de 2");
  });

  it("renders teacher groups from the server page", () => {
    const groups = groupTeacherAssignments([assignment(0), assignment(1)]);
    mocks.teachers = { rows: groups, page: 1, pages: 1, total: 1, status: "ready" };
    const html = renderToStaticMarkup(
      createElement(AcademicAssignmentsDirectory, {
        state: state(2, "teacher"),
        canManage: false,
      }),
    );
    expect(html).toContain("Docente 0");
    expect(html).toContain("2 asignaciones");
  });

  it("shows a retry state when the page fails to load", () => {
    mocks.assignments = { rows: [], page: 1, pages: 1, total: 0, status: "error" };
    const html = renderToStaticMarkup(
      createElement(AcademicAssignmentsDirectory, { state: state(), canManage: false }),
    );
    expect(html).toContain("No se pudo cargar la carga docente");
    expect(html).toContain("Reintentar");
  });
});
