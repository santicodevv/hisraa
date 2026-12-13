import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CourseDetailWorkspace } from "./course-detail-workspace";
import { CourseListWorkspace } from "./course-list-workspace";
import type { CourseDetailDto, CourseListDto, CourseSummaryDto } from "../schemas/course-schemas";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/api/bff-client", () => ({ bffFetch: vi.fn() }));

const summary: CourseSummaryDto = {
  sectionId: "s1",
  label: "1.º de Primaria A",
  academicYearId: "y",
  academicYearCode: "2026-2027",
  isClosed: false,
  gradeLevelId: "g1",
  gradeLevelName: "1.º de Primaria",
  gradeOrder: 1,
  sectionCode: "A",
  shift: "Morning",
  capacity: 30,
  activeCount: 24,
  tutorName: null,
  isTutor: true,
  mySubjectCount: 2,
};
const list = (over: Partial<CourseListDto> = {}): CourseListDto => ({
  academicYearId: "y",
  academicYearCode: "2026-2027",
  canSeeAllCourses: true,
  canManageStudents: true,
  courses: [summary],
  ...over,
});
const detail = (over: Partial<CourseDetailDto> = {}): CourseDetailDto => ({
  course: summary,
  canManageStudents: false,
  students: [
    {
      enrollmentId: "e1",
      studentId: "st1",
      studentCode: "A-1",
      studentFullName: "Ana Pérez",
      status: "Active",
      admissionType: null,
      isRepeatingGrade: null,
    },
  ],
  subjects: [
    {
      teacherAssignmentId: "t1",
      subjectId: "m1",
      subjectName: "Matemática",
      teacherName: "Luis",
      isMine: true,
    },
  ],
  candidates: [],
  transferTargets: [],
  ...over,
});
const render = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);

describe("lista de cursos", () => {
  it("muestra tarjetas con cupo, tutor vacío e insignias del docente", () => {
    const html = render(
      createElement(CourseListWorkspace, { list: list(), problem: null, canRead: true }),
    );
    expect(html).toContain("1.º de Primaria A");
    expect(html).toContain("24/30 estudiantes");
    expect(html).toContain("Tutor: —");
    expect(html).toContain("Tus materias: 2");
    expect(html).toContain('href="/academic/courses/s1"');
    expect(html).toContain("2026-2027");
  });
  it("explica el estado vacío según el rol", () => {
    const staff = render(
      createElement(CourseListWorkspace, {
        list: list({ courses: [] }),
        problem: null,
        canRead: true,
      }),
    );
    expect(staff).toContain("Crea secciones en Grados y secciones");
    const teacher = render(
      createElement(CourseListWorkspace, {
        list: list({ courses: [], canSeeAllCourses: false }),
        problem: null,
        canRead: true,
      }),
    );
    expect(teacher).toContain("Aún no tienes cursos asignados");
  });
  it("sin permiso no muestra cursos", () => {
    const html = render(
      createElement(CourseListWorkspace, { list: null, problem: null, canRead: false }),
    );
    expect(html).toContain("Sin permiso para consultar los cursos");
  });
});

describe("detalle del curso", () => {
  it("el docente ve la lista solo lectura sin acciones ni insignias de ingreso", () => {
    const html = render(
      createElement(CourseDetailWorkspace, { detail: detail(), problem: null, csrfToken: "c" }),
    );
    expect(html).toContain("Ana Pérez");
    expect(html).toContain("Estudiantes");
    expect(html).toContain("Materias");
    expect(html).not.toContain("Agregar estudiantes");
    expect(html).not.toContain("Retirar");
    expect(html).not.toContain("Nuevo ingreso");
  });
  it("quien gestiona ve agregar y retirar", () => {
    const html = render(
      createElement(CourseDetailWorkspace, {
        detail: detail({ canManageStudents: true }),
        problem: null,
        csrfToken: "c",
      }),
    );
    expect(html).toContain("Agregar estudiantes");
    expect(html).toContain("Retirar");
  });
  it("sin acceso muestra curso no encontrado con vuelta a la lista", () => {
    const html = render(
      createElement(CourseDetailWorkspace, { detail: null, problem: null, csrfToken: "c" }),
    );
    expect(html).toContain("No encontramos este curso");
    expect(html).toContain('href="/academic/courses"');
  });
});
