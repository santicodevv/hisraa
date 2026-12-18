import { describe, expect, it } from "vitest";
import {
  courseHref,
  courseOccupancyPercent,
  courseTeacherBadges,
  courseTutorLabel,
  emptyCoursesCopy,
  filterCourses,
  attendanceCourseFor,
  courseGradingHref,
  courseTabsFor,
  resolveGradingSelection,
  filterRoster,
  ownCourseSubjects,
  groupCoursesByGrade,
  parseCourseTab,
  studentBadges,
  summarizeCourseList,
  toggleAllCandidates,
  toggleCandidate,
  transferTargetLabel,
  type CourseStudentDto,
  type CourseSummaryDto,
  paginateRoster,
} from "./course-schemas";

function course(over: Partial<CourseSummaryDto>): CourseSummaryDto {
  return {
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
    isTutor: false,
    isLeader: false,
    mySubjectCount: 0,
    ...over,
  };
}
function student(over: Partial<CourseStudentDto>): CourseStudentDto {
  return {
    enrollmentId: "e",
    studentId: "st",
    studentCode: "A-1",
    studentFullName: "Ana Pérez",
    status: "Active",
    admissionType: "NewAdmission",
    isRepeatingGrade: false,
    ...over,
  };
}

describe("esquemas de cursos", () => {
  it("agrupa por grado según gradeOrder y ordena secciones", () => {
    const groups = groupCoursesByGrade([
      course({
        sectionId: "b",
        sectionCode: "B",
        label: "2.º B",
        gradeLevelId: "g2",
        gradeOrder: 2,
      }),
      course({ sectionId: "a2", sectionCode: "B" }),
      course({ sectionId: "a1", sectionCode: "A" }),
    ]);
    expect(groups.map((g) => g.gradeLevelId)).toEqual(["g1", "g2"]);
    expect(groups[0]?.courses.map((c) => c.sectionId)).toEqual(["a1", "a2"]);
  });

  it("filtra por curso o tutor sin acentos ni mayúsculas", () => {
    const list = [
      course({}),
      course({
        sectionId: "x",
        label: "2.º B",
        tutorName: "Mónica Díaz",
        activeCount: 30,
        capacity: 30,
      }),
    ];
    expect(filterCourses(list, "monica").map((c) => c.sectionId)).toEqual(["x"]);
    expect(filterCourses(list, "primaria")).toHaveLength(1);
    expect(filterCourses(list, "", "available").map((c) => c.sectionId)).toEqual(["s1"]);
    expect(filterCourses(list, "", "full").map((c) => c.sectionId)).toEqual(["x"]);
    expect(summarizeCourseList(list)).toEqual({ all: 2, available: 1, full: 1 });
  });

  it("calcula ocupación y etiquetas de tutor e insignias del docente", () => {
    expect(courseOccupancyPercent(course({ capacity: 0 }))).toBe(100);
    expect(courseOccupancyPercent(course({}))).toBe(80);
    expect(courseTutorLabel(course({}))).toBe("Tutor: —");
    expect(
      courseTeacherBadges(course({ isTutor: true, mySubjectCount: 2 })).map((b) => b.label),
    ).toEqual(["Tutor", "Tus materias: 2"]);
    expect(courseTeacherBadges(course({}))).toEqual([]);
  });

  it("explica los estados vacíos para el personal y para docentes", () => {
    expect(emptyCoursesCopy(true, true).description).toContain("Grados y secciones");
    expect(emptyCoursesCopy(false, true).title).toBe("Aún no tienes cursos asignados");
    expect(emptyCoursesCopy(true, false).title).toContain("año escolar");
  });

  it("oculta las insignias de ingreso cuando los datos vienen nulos (docentes)", () => {
    expect(studentBadges(student({ admissionType: null, isRepeatingGrade: null }))).toEqual([]);
    expect(
      studentBadges(student({ admissionType: "Returning", isRepeatingGrade: true })).map(
        (b) => b.label,
      ),
    ).toEqual(["Reinscrito", "Repite"]);
  });

  it("busca en la lista de estudiantes por nombre o código", () => {
    const roster = [student({}), student({ studentFullName: "Luis", studentCode: "Z-9" })];
    expect(filterRoster(roster, "z-9")).toHaveLength(1);
  });

  it("impide elegir más estudiantes que cupos restantes", () => {
    const one = toggleCandidate(new Set(), "a", 1);
    expect(one.blocked).toBe(false);
    const blocked = toggleCandidate(one.selected, "b", 1);
    expect(blocked.blocked).toBe(true);
    expect([...blocked.selected]).toEqual(["a"]);
    expect(toggleCandidate(one.selected, "a", 1).selected.size).toBe(0);
    const all = toggleAllCandidates(new Set(), ["a", "b", "c"], 2);
    expect([...all.selected]).toEqual(["a", "b"]);
    expect(all.blocked).toBe(true);
    expect(toggleAllCandidates(all.selected, ["a", "b"], 2).selected.size).toBe(0);
  });

  it("resuelve rutas, pestañas y etiquetas de traslado", () => {
    expect(courseHref("abc")).toBe("/academic/courses/abc");
    expect(parseCourseTab("subjects")).toBe("subjects");
    expect(parseCourseTab("otra")).toBe("students");
    expect(
      transferTargetLabel({ sectionId: "s", label: "1.º B", capacity: 30, activeCount: 29 }),
    ).toBe("1.º B · 1 cupo");
  });
});

describe("paginateRoster", () => {
  const items = Array.from({ length: 23 }, (_, i) => i);
  it("splits into pages of 10 and clamps the page", () => {
    expect(paginateRoster(items, 1)).toMatchObject({
      page: 1,
      pages: 3,
      total: 23,
      items: items.slice(0, 10),
    });
    expect(paginateRoster(items, 3).items).toEqual([20, 21, 22]);
    expect(paginateRoster(items, 9).page).toBe(3);
    expect(paginateRoster([], 1)).toMatchObject({ page: 1, pages: 1, items: [] });
  });
});

describe("asistencia en el curso", () => {
  const base = {
    sectionId: "s",
    label: "1.º A",
    academicYearId: "y",
    academicYearCode: "2026-2027",
    isClosed: true,
    activeCount: 20,
  } as CourseSummaryDto;
  const subject = {
    teacherAssignmentId: "t",
    subjectId: "m",
    subjectName: "Mat",
    teacherName: "L",
  };
  it("la pestaña solo existe con acceso de lectura", () => {
    expect(courseTabsFor(true).map((tab) => tab.value)).toContain("attendance");
    expect(courseTabsFor(false).map((tab) => tab.value)).not.toContain("attendance");
    expect(parseCourseTab("attendance", courseTabsFor(false))).toBe("students");
    expect(parseCourseTab("attendance", courseTabsFor(true))).toBe("attendance");
  });
  it("la pestaña Calificaciones solo existe con acceso de lectura", () => {
    expect(courseTabsFor(false, true).map((tab) => tab.value)).toContain("grading");
    expect(courseTabsFor(true, false).map((tab) => tab.value)).not.toContain("grading");
    expect(parseCourseTab("grading", courseTabsFor(true, false))).toBe("students");
    expect(parseCourseTab("grading", courseTabsFor(false, true))).toBe("grading");
  });
  it("elige una materia propia y un período válido para calificar", () => {
    const mine = (id: string) => ({ ...subject, teacherAssignmentId: id, isMine: true });
    const other = { ...subject, teacherAssignmentId: "x", isMine: false };
    expect(resolveGradingSelection([other], "x", "P2")).toBeNull();
    expect(resolveGradingSelection([other, mine("a"), mine("b")])).toEqual({
      teacherAssignmentId: "a",
      period: "P1",
    });
    expect(resolveGradingSelection([mine("a"), mine("b")], "b", "P3")).toEqual({
      teacherAssignmentId: "b",
      period: "P3",
    });
    expect(resolveGradingSelection([mine("a")], "x", "FINAL")).toEqual({
      teacherAssignmentId: "a",
      period: "P1",
    });
  });
  it("arma la URL del curso conservando otros parámetros", () => {
    expect(courseGradingHref("/academic/courses/s", "?tab=grading&x=1", "t 1", "P2")).toBe(
      "/academic/courses/s?tab=grading&x=1&subject=t+1&period=P2",
    );
  });
  it("solo las materias propias sirven para pasar lista", () => {
    const mine = { ...subject, isMine: true };
    expect(
      ownCourseSubjects([mine, { ...subject, teacherAssignmentId: "x", isMine: false }]),
    ).toEqual([mine]);
    expect(attendanceCourseFor(base, mine)).toMatchObject({
      teacherAssignmentId: "t",
      sectionId: "s",
      isAcademicYearClosed: true,
      subjectName: "Mat",
    });
  });
});
