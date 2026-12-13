import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TeacherAssignmentDto } from "@/lib/api/types";
import { groupTeacherAssignments } from "../schemas/academic-view";
import { useAcademicAssignmentDirectory } from "../hooks/use-academic-assignment-directory";
import type { AcademicState } from "../hooks/use-academic-workspace";
import { AcademicAssignmentsDirectory } from "./academic-assignments-directory";

const mocks = vi.hoisted(() => ({ page: "1" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams({ page: mocks.page }),
}));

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

function state(count = 24, view = "section") {
  const filteredAssignments = Array.from({ length: count }, (_, index) => assignment(index));
  return {
    filteredAssignments,
    teacherGroups: groupTeacherAssignments(filteredAssignments),
    assignmentView: view,
    selectedAcademicYearId: "year",
    overview: { academicYears: [{ id: "year", code: "2026-2027" }] },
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
  if (!result) throw new Error("No se obtuvo el directorio de prueba.");
  return result;
}

beforeEach(() => {
  mocks.page = "1";
  vi.stubGlobal("window", {
    location: {
      origin: "http://colegio-a.localhost:3000",
      href: "http://colegio-a.localhost:3000/academic/assignments?page=3&context=qa",
      pathname: "/academic/assignments",
      search: "?page=3&context=qa",
    },
    history: { replaceState: vi.fn() },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("paginación de carga docente", () => {
  it("navega todas las asignaciones en páginas de diez sin pérdidas ni duplicados", () => {
    const input = state();
    const rows = ["1", "2", "3"].flatMap((page) => {
      mocks.page = page;
      const result = list(input);
      expect(result.assignments.rows).toHaveLength(page === "3" ? 4 : 10);
      return result.assignments.rows;
    });
    expect(rows.map((row) => row.id)).toEqual(input.filteredAssignments.map((row) => row.id));
  });

  it("loads the by-teacher view from the API instead of grouping the full workload", () => {
    const input = state(24, "teacher");
    mocks.page = "2";
    const result = list(input);
    expect(result.pagination).toBe(result.teachers);
    expect(result.teachers).toMatchObject({ status: "loading", page: 1, total: 0, rows: [] });
    expect(result.hasResults).toBe(true);
  });

  it("reinicia página al cambiar año o agrupación y conserva otros parámetros", () => {
    mocks.page = "3";
    const input = state();
    const result = list(input);
    result.setAcademicYear("other-year");
    expect(input.setSelectedAcademicYearId).toHaveBeenCalledWith("other-year");
    expect(window.history.replaceState).toHaveBeenLastCalledWith(
      null,
      "",
      "/academic/assignments?page=1&context=qa",
    );
    result.setView("teacher");
    expect(input.setAssignmentView).toHaveBeenCalledWith("teacher");
    expect(window.history.replaceState).toHaveBeenLastCalledWith(
      null,
      "",
      "/academic/assignments?page=1&context=qa",
    );
  });

  it("ajusta una página fuera de rango cuando disminuyen los registros", () => {
    mocks.page = "9";
    expect(list(state(13)).assignments).toMatchObject({ page: 2, pages: 2 });
    expect(list(state(13)).assignments.rows).toHaveLength(3);
    expect(list(state(0)).assignments).toMatchObject({ page: 1, pages: 1, rows: [] });
  });

  it("escritorio y móvil muestran la misma página y los controles compartidos", () => {
    mocks.page = "2";
    const html = renderToStaticMarkup(
      createElement(AcademicAssignmentsDirectory, { state: state(19), canManage: false }),
    );
    expect(html.match(/<tbody[^>]*>[\s\S]*?<\/tbody>/)?.[0].match(/<tr/g)).toHaveLength(9);
    expect(html.match(/<li /g)).toHaveLength(9);
    expect(html).not.toContain("Materia 0<");
    expect(html).toContain("Materia 18");
    expect(html).toContain("Anterior");
    expect(html).toContain("Siguiente");
    expect(html).toContain("Página 2 de 2");
  });
});
