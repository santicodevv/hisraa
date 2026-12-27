import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { gradingWorkspace } from "../../grading/tests/grading-test-data";
import type { CourseListDto } from "../schemas/course-schemas";
import { technicalClass, technicalDetail } from "../tests/technical-class-test-data";
import { CourseListWorkspace } from "./course-list-workspace";
import {
  TechnicalClassWorkspace,
  type TechnicalClassWorkspaceProps,
} from "./technical-class-workspace";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("@/lib/api/bff-client", () => ({ bffFetch: vi.fn() }));

const list = (over: Partial<CourseListDto> = {}): CourseListDto => ({
  academicYearId: "y",
  academicYearCode: "2026-2027",
  canSeeAllCourses: false,
  canManageStudents: false,
  courses: [],
  ...over,
});
const renderList = (value: CourseListDto) =>
  renderToStaticMarkup(
    createElement(CourseListWorkspace, { list: value, problem: null, canRead: true }),
  );
function renderClass(search = "", over: Partial<TechnicalClassWorkspaceProps> = {}) {
  nav.search = search;
  return renderToStaticMarkup(
    createElement(TechnicalClassWorkspace, {
      detail: technicalDetail(),
      problem: null,
      csrfToken: "c",
      attendance: { canRead: true, canRecord: true, today: "2026-12-01" },
      grading: { canRead: true, initial: null },
      ...over,
    }),
  );
}

describe("clases técnicas en Cursos", () => {
  it("un docente que solo da técnicas ve sus clases", () => {
    const html = renderList(list({ technicalClasses: [technicalClass()] }));
    expect(html).toContain("Clases técnicas");
    expect(html).toContain("Redes I");
    expect(html).toContain("Informática 4.º");
    expect(html).toContain("Secciones A y C");
    expect(html).toContain('href="/academic/courses/technical/t9"');
    expect(html).not.toContain("Aún no tienes cursos asignados");
  });
  it("un docente que solo da técnicas puede buscar, sin filtros de cupo", () => {
    const html = renderList(list({ technicalClasses: [technicalClass()] }));
    expect(html).toContain('aria-label="Buscar clase técnica"');
    expect(html).toContain("1 de 1 clase");
    expect(html).not.toContain("Con cupo");
  });
  it("sin clases técnicas no se menciona nada técnico", () => {
    for (const value of [list(), list({ technicalClasses: [] })]) {
      const html = renderList(value);
      expect(html).not.toMatch(/técnic/i);
      expect(html).toContain("Aún no tienes cursos asignados");
    }
  });
});

describe("detalle de una clase técnica", () => {
  it("reúne en una lista a los estudiantes con su sección", () => {
    const html = renderClass();
    expect(html).toContain("Ana Pérez");
    expect(html).toContain("Sección A");
    expect(html).toContain("Carlos Díaz");
    expect(html).toContain("Sección C");
    expect(html).not.toContain(">Materias<");
    expect(html).not.toContain(">Promoción<");
  });
  it("solo ofrece las pestañas que el docente puede consultar", () => {
    const html = renderClass("tab=grading", {
      attendance: { canRead: false, canRecord: false, today: "2026-12-01" },
      grading: { canRead: false, initial: null },
    });
    expect(html).not.toContain(">Asistencia<");
    expect(html).not.toContain(">Calificaciones<");
    expect(html).toContain("Ana Pérez");
  });
  it("la planilla muestra la columna Sección solo en clases técnicas", () => {
    const workspace = { ...gradingWorkspace(2), selectedTeacherAssignmentId: "t9" };
    const technical = {
      ...workspace,
      selectedSectionId: null,
      gradebookRows: workspace.gradebookRows.map((row) => ({ ...row, sectionCode: "C" })),
    };
    const html = (value: typeof workspace) =>
      renderClass("tab=grading", {
        grading: {
          canRead: true,
          initial: { teacherAssignmentId: "t9", workspace: value, problem: null },
        },
      });
    expect(html(technical as typeof workspace)).toContain('data-label="Sección"');
    expect(html(workspace)).not.toContain('data-label="Sección"');
  });
  it("la recuperación se elige junto a los períodos", () => {
    const html = renderClass("tab=grading");
    expect(html).toContain("Períodos (P1–P4)");
    expect(html).toContain("Recuperación");
  });
  it("explica cuando la clase no existe o no es suya", () => {
    expect(renderClass("", { detail: null })).toContain("No encontramos esta clase");
  });
});
