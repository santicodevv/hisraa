import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CourseDetailWorkspace } from "./course-detail-workspace";
import { CourseListWorkspace } from "./course-list-workspace";
import type {
  CourseAttendanceAccess,
  CourseGradingAccess,
  CourseDetailDto,
  CourseListDto,
  CourseSummaryDto,
} from "../schemas/course-schemas";

import { gradingWorkspace } from "../../grading/tests/grading-test-data";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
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
  isLeader: false,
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
const access = (over: Partial<CourseAttendanceAccess> = {}): CourseAttendanceAccess => ({
  canRead: true,
  canRecord: true,
  today: "2026-12-01",
  ...over,
});
const gradingAccess = (over: Partial<CourseGradingAccess> = {}): CourseGradingAccess => ({
  canRead: false,
  initial: null,
  ...over,
});
const subject = (id: string, name: string, isMine: boolean) => ({
  teacherAssignmentId: id,
  subjectId: `m-${id}`,
  subjectName: name,
  teacherName: "Luis",
  isMine,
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
      createElement(CourseDetailWorkspace, {
        detail: detail(),
        problem: null,
        csrfToken: "c",
        attendance: access(),
        grading: gradingAccess(),
      }),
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
        attendance: access(),
        grading: gradingAccess(),
      }),
    );
    expect(html).toContain("Agregar estudiantes");
    expect(html).toContain("Retirar");
  });
  it("sin acceso muestra curso no encontrado con vuelta a la lista", () => {
    const html = render(
      createElement(CourseDetailWorkspace, {
        detail: null,
        problem: null,
        csrfToken: "c",
        attendance: access(),
        grading: gradingAccess(),
      }),
    );
    expect(html).toContain("No encontramos este curso");
    expect(html).toContain('href="/academic/courses"');
  });
});

describe("pestaña Asistencia del curso", () => {
  const open = (d: CourseDetailDto, a = access()) => {
    nav.search = "tab=attendance";
    return render(
      createElement(CourseDetailWorkspace, {
        detail: d,
        problem: null,
        csrfToken: "c",
        attendance: a,
        grading: gradingAccess(),
      }),
    );
  };
  it("con permiso y capacidad aparece como pestaña", () => {
    nav.search = "";
    const html = render(
      createElement(CourseDetailWorkspace, {
        detail: detail(),
        problem: null,
        csrfToken: "c",
        attendance: access(),
        grading: gradingAccess(),
      }),
    );
    expect(html).toContain("Asistencia");
  });
  it("sin permiso o capacidad se oculta y la URL cae a Estudiantes", () => {
    const html = open(detail(), access({ canRead: false, canRecord: false }));
    expect(html).not.toContain("Asistencia");
    expect(html).toContain("Ana Pérez");
  });
  it("con una sola materia propia la selecciona sin selector y abre el pase de lista", () => {
    const html = open(
      detail({ subjects: [subject("t1", "Matemática", true), subject("t2", "Lengua", false)] }),
    );
    expect(html).toContain("Matemática");
    expect(html).not.toContain('name="attendance-subject"');
    expect(html).not.toContain("Lengua");
    expect(html).toContain('aria-label="Fecha de asistencia"');
    expect(html).not.toContain("Resumen");
  });
  it("con varias materias propias ofrece selector y respeta ?subject=", () => {
    nav.search = "tab=attendance&subject=t2";
    const html = render(
      createElement(CourseDetailWorkspace, {
        detail: detail({
          subjects: [subject("t1", "Matemática", true), subject("t2", "Lengua", true)],
        }),
        problem: null,
        csrfToken: "c",
        attendance: access(),
        grading: gradingAccess(),
      }),
    );
    const trigger = html.match(
      /<button[^>]*name="attendance-subject"[^>]*>[\s\S]*?<\/button>/,
    )?.[0];
    expect(trigger).toBeTruthy();
    expect(trigger).toContain("Lengua");
    expect(trigger).not.toContain("Matemática");
  });
  it("sin materias propias muestra el estado vacío y no permite registrar", () => {
    const html = open(
      detail({ subjects: [subject("t1", "Matemática", false)] }),
      access({ canRecord: false }),
    );
    expect(html).toContain("Solo los docentes de este curso pasan asistencia de sus materias.");
    expect(html).not.toContain('aria-label="Fecha de asistencia"');
    expect(html).not.toContain("Guardar");
  });
});

describe("pestaña Calificaciones del curso", () => {
  const open = (
    d: CourseDetailDto,
    g = gradingAccess({ canRead: true }),
    query = "tab=grading",
  ) => {
    nav.search = query;
    return render(
      createElement(CourseDetailWorkspace, {
        detail: d,
        problem: null,
        csrfToken: "c",
        attendance: access({ canRead: false, canRecord: false }),
        grading: g,
      }),
    );
  };
  it("con acceso de lectura aparece como pestaña", () => {
    expect(open(detail(), gradingAccess({ canRead: true }), "")).toContain("Calificaciones");
  });
  it("sin acceso se oculta y la URL cae a Estudiantes", () => {
    const html = open(detail(), gradingAccess({ canRead: false }));
    expect(html).not.toContain("Calificaciones");
    expect(html).toContain("Ana Pérez");
  });
  it("con una sola materia propia la selecciona sin selector de materia", () => {
    const html = open(
      detail({ subjects: [subject("t1", "Matemática", true), subject("t2", "Lengua", false)] }),
    );
    expect(html).toContain("Matemática");
    expect(html).not.toContain('name="grading-subject"');
    expect(html).not.toContain("Lengua");
    expect(html).toContain("Cargando calificaciones");
  });
  it("con varias materias propias ofrece selector y respeta ?subject=", () => {
    const html = open(
      detail({ subjects: [subject("t1", "Matemática", true), subject("t2", "Lengua", true)] }),
      gradingAccess({ canRead: true }),
      "tab=grading&subject=t2",
    );
    const trigger = html.match(/<button[^>]*name="grading-subject"[^>]*>[\s\S]*?<\/button>/)?.[0];
    expect(trigger).toBeTruthy();
    expect(trigger).toContain("Lengua");
    expect(trigger).not.toContain("Matemática");
  });
  it("sin materias propias muestra el estado vacío", () => {
    const html = open(detail({ subjects: [subject("t1", "Matemática", false)] }));
    expect(html).toContain(
      "Solo los docentes de este curso registran calificaciones de sus materias.",
    );
    expect(html).not.toContain('name="grading-period"');
  });
  it("usa el cuaderno del servidor, abierto en el primer período sin publicar", () => {
    const html = open(
      detail(),
      gradingAccess({
        canRead: true,
        initial: {
          teacherAssignmentId: "t1",
          workspace: {
            ...gradingWorkspace(3),
            selectedTeacherAssignmentId: "t1",
            selectedPeriodCode: "P2",
          },
          problem: null,
        },
      }),
      "tab=grading",
    );
    expect(html).toContain("Primero A");
    expect(html).toContain("Período en curso");
    expect(html).not.toContain('name="grading-period"');
    expect(html).toContain('aria-label="Planilla de calificaciones"');
    expect(html).not.toContain("Cargando calificaciones");
    expect(html).toContain("Recuperación");
  });
  it("abre la vista de recuperación por materia para el docente cuando ?mode=recovery", () => {
    const html = open(detail(), gradingAccess({ canRead: true }), "tab=grading&mode=recovery");
    expect(html).toContain("Recuperación de Matemática");
    expect(html).toContain("Cargando recuperaciones");
  });
});
