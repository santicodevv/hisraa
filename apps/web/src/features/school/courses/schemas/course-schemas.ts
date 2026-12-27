import type { EnrollmentStatus, ProblemDetails, SchoolShift } from "@/lib/api/types";
import type { TeacherAttendanceCourseDto } from "../../attendance/schemas/attendance-types";
import type { TeacherGradingWorkspaceDto } from "../../grading/schemas/grading-types";
import type { PlacementCandidateDto } from "../../enrollments/schemas/placement-schemas";
import type { TechnicalClassDto } from "./technical-class";

export const COURSES_HREF = "/academic/courses";
export const COURSES_PERMISSION = "institution.academic.courses.read";

export interface CourseSummaryDto {
  sectionId: string;
  label: string;
  academicYearId: string;
  academicYearCode: string;
  isClosed: boolean;
  gradeLevelId: string;
  gradeLevelName: string;
  gradeOrder: number;
  sectionCode: string;
  shift: SchoolShift;
  capacity: number;
  activeCount: number;
  tutorName: string | null;
  isTutor: boolean;
  /** El usuario que consulta es el encargado del curso (decide la promoción). */
  isLeader: boolean;
  mySubjectCount: number;
}

export interface CourseListDto {
  academicYearId: string | null;
  academicYearCode: string | null;
  canSeeAllCourses: boolean;
  canManageStudents: boolean;
  courses: CourseSummaryDto[];
  /** Clases técnicas propias; vacío si el colegio no tiene ese módulo. */
  technicalClasses?: TechnicalClassDto[];
}

export type CourseAdmissionType = "NewAdmission" | "Returning" | "Transfer";

export interface CourseStudentDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  status: EnrollmentStatus;
  /** Null cuando quien consulta no puede ver todos los cursos (docentes). */
  admissionType: CourseAdmissionType | null;
  isRepeatingGrade: boolean | null;
  /** Solo en clases técnicas, que mezclan estudiantes de varias secciones. */
  sectionCode?: string;
}

export interface CourseSubjectDto {
  teacherAssignmentId: string;
  subjectId: string;
  subjectName: string;
  teacherName: string;
  isMine: boolean;
}

export interface CourseTransferTargetDto {
  sectionId: string;
  label: string;
  capacity: number;
  activeCount: number;
}

export interface CourseDetailDto {
  course: CourseSummaryDto;
  canManageStudents: boolean;
  students: CourseStudentDto[];
  subjects: CourseSubjectDto[];
  candidates: PlacementCandidateDto[];
  transferTargets: CourseTransferTargetDto[];
  /** Técnicas de los estudiantes del curso; vacío o ausente sin el módulo de técnicas. */
  technicalTracks?: CourseTechnicalTrackDto[];
}

export interface CourseTechnicalTrackDto {
  technicalTrackId: string;
  name: string;
  studentCount: number;
}

export interface CourseGradeGroup {
  gradeLevelId: string;
  gradeLevelName: string;
  courses: CourseSummaryDto[];
}

/** Pestañas del detalle del curso. */
export const COURSE_TABS = [
  { value: "students", label: "Estudiantes" },
  { value: "subjects", label: "Materias" },
  { value: "attendance", label: "Asistencia" },
  { value: "grading", label: "Calificaciones" },
  { value: "promotion", label: "Promoción" },
] as const;
export type CourseTab = (typeof COURSE_TABS)[number]["value"];

/** Asistencia y Calificaciones solo existen para quien puede consultarlas. */
export function courseTabsFor(
  canReadAttendance: boolean,
  canReadGrading = false,
  canPromote = false,
) {
  return COURSE_TABS.filter(
    (tab) =>
      (canReadAttendance || tab.value !== "attendance") &&
      (canReadGrading || tab.value !== "grading") &&
      (canPromote || tab.value !== "promotion"),
  );
}

export function parseCourseTab(
  value: string | null | undefined,
  tabs: readonly { value: CourseTab }[] = COURSE_TABS,
): CourseTab {
  return tabs.find((tab) => tab.value === value)?.value ?? "students";
}

export interface CourseAttendanceAccess {
  canRead: boolean;
  canRecord: boolean;
  /** Fecha de hoy en República Dominicana calculada en el servidor. */
  today: string;
}

/** Materia de calificaciones cargada por el servidor; el período es el activo (primero sin publicar). */
export interface CourseGradingInitial {
  teacherAssignmentId: string;
  workspace: TeacherGradingWorkspaceDto | null;
  problem: ProblemDetails | null;
}

export interface CourseGradingAccess {
  canRead: boolean;
  initial: CourseGradingInitial | null;
}

/** Materia propia pedida en la URL (o la primera); null si no hay materias propias. */
export function resolveGradingSelection(
  subjects: readonly CourseSubjectDto[],
  requestedSubject?: string | null,
) {
  const own = ownCourseSubjects(subjects);
  const subject = own.find((item) => item.teacherAssignmentId === requestedSubject) ?? own[0];
  return subject ? { teacherAssignmentId: subject.teacherAssignmentId } : null;
}

/** Calificaciones en la URL: solo la materia; el período lo decide el orden de publicación. */
export function courseGradingHref(pathname: string, search: string, teacherAssignmentId: string) {
  const params = new URLSearchParams(search);
  params.set("tab", "grading");
  params.set("subject", teacherAssignmentId);
  params.delete("period");
  return `${pathname}?${params}`;
}

/** La asistencia se registra por asignación docente: solo las materias propias. */
export function ownCourseSubjects(subjects: readonly CourseSubjectDto[]) {
  return subjects.filter((subject) => subject.isMine);
}

export function attendanceCourseFor(
  course: CourseSummaryDto,
  subject: CourseSubjectDto,
): TeacherAttendanceCourseDto {
  return {
    teacherAssignmentId: subject.teacherAssignmentId,
    academicYearId: course.academicYearId,
    academicYearName: course.academicYearCode,
    isAcademicYearClosed: course.isClosed,
    sectionId: course.sectionId,
    sectionLabel: course.label,
    subjectId: subject.subjectId,
    subjectName: subject.subjectName,
    activeStudentCount: course.activeCount,
    recordedCount: 0,
  };
}

export function courseHref(sectionId: string) {
  return `${COURSES_HREF}/${encodeURIComponent(sectionId)}`;
}

const PROBLEM_MESSAGES: Record<string, string> = {
  "Course.InvalidYear": "El año escolar seleccionado no existe.",
  "Course.NotFound": "No encontramos este curso o no tienes acceso a él.",
};

export function localizeCourseProblem(problem: ProblemDetails): ProblemDetails {
  const message = PROBLEM_MESSAGES[problem.title];
  return message ? { ...problem, detail: message } : problem;
}

export function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es").trim();
}

function matches(query: string, ...values: (string | null | undefined)[]) {
  const search = normalizeSearch(query);
  return !search || values.some((value) => normalizeSearch(value ?? "").includes(search));
}

const byText = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });

export type CourseListFilter = "all" | "available" | "full";

export interface CourseListSummary {
  all: number;
  available: number;
  full: number;
}

export function summarizeCourseList(courses: readonly CourseSummaryDto[]): CourseListSummary {
  let full = 0;
  for (const course of courses) {
    if (courseRemainingSeats(course) === 0) full += 1;
  }
  return {
    all: courses.length,
    available: courses.length - full,
    full,
  };
}

export function filterCourses(
  courses: readonly CourseSummaryDto[],
  query: string,
  filter: CourseListFilter = "all",
) {
  return courses.filter((course) => {
    if (filter === "available" && courseRemainingSeats(course) === 0) return false;
    if (filter === "full" && courseRemainingSeats(course) > 0) return false;
    return matches(query, course.label, course.tutorName);
  });
}

/** Agrupa por grado ordenado por `gradeOrder`; las secciones van por código. */
export function groupCoursesByGrade(courses: readonly CourseSummaryDto[]): CourseGradeGroup[] {
  const groups = new Map<string, CourseGradeGroup & { order: number }>();
  for (const course of courses) {
    const group = groups.get(course.gradeLevelId) ?? {
      gradeLevelId: course.gradeLevelId,
      gradeLevelName: course.gradeLevelName,
      order: course.gradeOrder,
      courses: [],
    };
    group.courses.push(course);
    groups.set(course.gradeLevelId, group);
  }
  return [...groups.values()]
    .sort((a, b) => a.order - b.order || byText(a.gradeLevelName, b.gradeLevelName))
    .map((group) => ({
      gradeLevelId: group.gradeLevelId,
      gradeLevelName: group.gradeLevelName,
      courses: [...group.courses].sort((a, b) => byText(a.sectionCode, b.sectionCode)),
    }));
}

export function courseRemainingSeats(course: Pick<CourseSummaryDto, "capacity" | "activeCount">) {
  return Math.max(0, course.capacity - course.activeCount);
}

export function courseOccupancyPercent(course: Pick<CourseSummaryDto, "capacity" | "activeCount">) {
  if (course.capacity <= 0) return 100;
  return Math.min(100, Math.round((course.activeCount / course.capacity) * 100));
}

export function courseStudentsLabel(course: Pick<CourseSummaryDto, "capacity" | "activeCount">) {
  return `${course.activeCount}/${course.capacity} estudiantes`;
}

export function courseTutorLabel(course: Pick<CourseSummaryDto, "tutorName">) {
  return `Tutor: ${course.tutorName ?? "—"}`;
}

export interface CourseBadge {
  label: string;
  variant: "default" | "outline" | "warning" | "secondary";
}

/** Insignias del docente en la tarjeta del curso. */
export function courseTeacherBadges(course: CourseSummaryDto): CourseBadge[] {
  const badges: CourseBadge[] = [];
  if (course.isTutor) badges.push({ label: "Tutor", variant: "default" });
  if (course.mySubjectCount > 0)
    badges.push({ label: `Tus materias: ${course.mySubjectCount}`, variant: "outline" });
  return badges;
}

export function emptyCoursesCopy(canSeeAllCourses: boolean, hasYear: boolean) {
  if (!hasYear)
    return {
      title: "No hay un año escolar abierto",
      description: canSeeAllCourses
        ? "Crea o abre un año escolar en Años escolares para ver los cursos."
        : "Cuando el colegio abra un año escolar verás aquí tus cursos.",
    };
  return canSeeAllCourses
    ? {
        title: "Aún no hay cursos",
        description: "Crea secciones en Grados y secciones para verlas aquí como cursos.",
      }
    : {
        title: "Aún no tienes cursos asignados",
        description: "Cuando te asignen materias o una tutoría, tus cursos aparecerán aquí.",
      };
}

export function filterRoster(students: readonly CourseStudentDto[], query: string) {
  return students
    .filter((student) => matches(query, student.studentFullName, student.studentCode))
    .sort((a, b) => byText(a.studentFullName, b.studentFullName));
}

const ADMISSION_BADGES: Record<CourseAdmissionType, CourseBadge> = {
  NewAdmission: { label: "Nuevo ingreso", variant: "outline" },
  Returning: { label: "Reinscrito", variant: "default" },
  Transfer: { label: "Traslado", variant: "secondary" },
};

/** Sin datos (docentes) no hay insignias. */
export function studentBadges(student: CourseStudentDto): CourseBadge[] {
  const badges: CourseBadge[] = [];
  if (student.admissionType) badges.push(ADMISSION_BADGES[student.admissionType]);
  if (student.isRepeatingGrade === true) badges.push({ label: "Repite", variant: "warning" });
  return badges;
}

export function filterCandidates(candidates: readonly PlacementCandidateDto[], query: string) {
  return candidates
    .filter((item) => matches(query, item.studentFullName, item.studentCode))
    .sort((a, b) => byText(a.studentFullName, b.studentFullName));
}

export interface SelectionResult {
  selected: ReadonlySet<string>;
  blocked: boolean;
}

/** Alterna un estudiante; bloquea elegir más estudiantes que cupos restantes. */
export function toggleCandidate(
  selected: ReadonlySet<string>,
  studentId: string,
  remainingSeats: number,
): SelectionResult {
  const next = new Set(selected);
  if (next.delete(studentId)) return { selected: next, blocked: false };
  if (next.size >= remainingSeats) return { selected, blocked: true };
  next.add(studentId);
  return { selected: next, blocked: false };
}

/** Marca (o desmarca) los visibles hasta agotar los cupos restantes. */
export function toggleAllCandidates(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
  remainingSeats: number,
): SelectionResult {
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  const next = new Set(selected);
  if (allSelected) {
    visibleIds.forEach((id) => next.delete(id));
    return { selected: next, blocked: false };
  }
  let blocked = false;
  for (const id of visibleIds) {
    if (next.has(id)) continue;
    if (next.size >= remainingSeats) {
      blocked = true;
      break;
    }
    next.add(id);
  }
  return { selected: next, blocked };
}

export function pruneSelection(
  selected: ReadonlySet<string>,
  candidates: readonly PlacementCandidateDto[],
) {
  const valid = new Set(candidates.map((item) => item.studentId));
  return new Set([...selected].filter((id) => valid.has(id)));
}

export function transferTargetLabel(target: CourseTransferTargetDto) {
  const left = Math.max(0, target.capacity - target.activeCount);
  return `${target.label} · ${left} ${left === 1 ? "cupo" : "cupos"}`;
}

export function seatsLabel(count: number) {
  return `${count} ${count === 1 ? "cupo disponible" : "cupos disponibles"}`;
}

export const COURSE_ROSTER_PAGE_SIZE = 10;

/** Página de la lista del curso; la página se ajusta al rango válido. */
export function paginateRoster<T>(
  items: readonly T[],
  page: number,
  pageSize = COURSE_ROSTER_PAGE_SIZE,
) {
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: current,
    pages,
    total: items.length,
    start,
  };
}
