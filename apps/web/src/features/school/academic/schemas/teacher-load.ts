/** Tablero de carga docente: cursos del año con las materias del plan de su grado. */

export type TeacherLoadStatus = "all" | "incomplete" | "complete";

export interface TeacherLoadSlotDto {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  isTechnical: boolean;
  inPlan: boolean;
  assignmentId: string | null;
  teacherMembershipId: string | null;
  teacherDisplayName: string | null;
}

export interface TeacherLoadSectionDto {
  sectionId: string;
  gradeLevelId: string;
  gradeLevelName: string;
  sectionCode: string;
  shift: string;
  tutorDisplayName: string | null;
  studentsCount: number;
  plannedCount: number;
  coveredCount: number;
  slots: TeacherLoadSlotDto[];
}

export interface TeacherLoadBoardDto {
  academicYearId: string | null;
  academicYearCode: string | null;
  yearClosed: boolean;
  total: number;
  page: number;
  pageSize: number;
  sectionsCount: number;
  completeSections: number;
  missingAssignments: number;
  gradesWithoutPlan: number;
  items: TeacherLoadSectionDto[];
}

export interface GradePlanDto {
  gradeLevelId: string;
  gradeLevelName: string;
  sectionsCount: number;
  subjectIds: string[];
}

export const TEACHER_LOAD_PAGE_SIZE = 10;
export const GRADE_PLAN_MAX_SUBJECTS = 60;

export const TEACHER_LOAD_FILTERS: ReadonlyArray<{ value: TeacherLoadStatus; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "incomplete", label: "Les faltan docentes" },
  { value: "complete", label: "Completos" },
];

const SHIFT_LABELS: Record<string, string> = {
  Morning: "Matutina",
  Afternoon: "Vespertina",
  FullDay: "Jornada extendida",
};

export function shiftLabel(shift: string): string {
  return SHIFT_LABELS[shift] ?? shift;
}

export function teacherLoadQueryString(query: {
  academicYearId?: string | null;
  search?: string;
  status?: TeacherLoadStatus;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (query.academicYearId) params.set("academicYearId", query.academicYearId);
  const search = query.search?.trim();
  if (search) params.set("search", search);
  if (query.status && query.status !== "all") params.set("status", query.status);
  params.set("page", String(query.page ?? 1));
  params.set("pageSize", String(TEACHER_LOAD_PAGE_SIZE));
  return params.toString();
}

export type CoverageTone = "none" | "partial" | "complete";

/** Sin plan, incompleto o con todas las materias del plan cubiertas. */
export function coverageTone(
  section: Pick<TeacherLoadSectionDto, "plannedCount" | "coveredCount">,
): CoverageTone {
  if (section.plannedCount === 0) return "none";
  return section.coveredCount >= section.plannedCount ? "complete" : "partial";
}

export function coveragePercent(
  section: Pick<TeacherLoadSectionDto, "plannedCount" | "coveredCount">,
): number {
  if (section.plannedCount === 0) return 0;
  return Math.round(
    (Math.min(section.coveredCount, section.plannedCount) / section.plannedCount) * 100,
  );
}

export function coverageLabel(
  section: Pick<TeacherLoadSectionDto, "plannedCount" | "coveredCount">,
): string {
  return section.plannedCount === 0
    ? "Sin plan"
    : `${section.coveredCount}/${section.plannedCount}`;
}

export function coverageSentence(
  section: Pick<TeacherLoadSectionDto, "plannedCount" | "coveredCount">,
): string {
  if (section.plannedCount === 0) return "El grado todavía no tiene plan de materias";
  if (section.coveredCount >= section.plannedCount) return "Todas las materias tienen docente";
  return `${section.coveredCount} de ${section.plannedCount} materias con docente`;
}

export function sectionTitle(
  section: Pick<TeacherLoadSectionDto, "gradeLevelName" | "sectionCode">,
) {
  return `${section.gradeLevelName} ${section.sectionCode}`;
}

/** Resumen del año para el aviso superior. */
export function describeBoard(
  board: Pick<TeacherLoadBoardDto, "missingAssignments" | "gradesWithoutPlan" | "sectionsCount">,
): { tone: "success" | "warning" | "neutral"; text: string } {
  if (board.sectionsCount === 0) return { tone: "neutral", text: "No hay cursos en este año" };
  const parts: string[] = [];
  if (board.missingAssignments > 0)
    parts.push(
      `${board.missingAssignments} ${board.missingAssignments === 1 ? "materia" : "materias"} sin docente`,
    );
  if (board.gradesWithoutPlan > 0)
    parts.push(
      `${board.gradesWithoutPlan} ${board.gradesWithoutPlan === 1 ? "grado" : "grados"} sin plan`,
    );
  return parts.length
    ? { tone: "warning", text: parts.join(" · ") }
    : { tone: "success", text: "Todos los cursos tienen sus docentes" };
}

/** Agrupa los cursos de la página por grado, conservando el orden del servidor. */
export function groupSectionsByGrade(items: readonly TeacherLoadSectionDto[]) {
  const groups: Array<{
    gradeLevelId: string;
    gradeLevelName: string;
    sections: TeacherLoadSectionDto[];
  }> = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.gradeLevelId === item.gradeLevelId) last.sections.push(item);
    else
      groups.push({
        gradeLevelId: item.gradeLevelId,
        gradeLevelName: item.gradeLevelName,
        sections: [item],
      });
  }
  return groups;
}

/** El curso elegido si sigue en la página; si no, el primero. */
export function resolveSelectedSection(
  items: readonly TeacherLoadSectionDto[],
  selectedId: string | null,
): TeacherLoadSectionDto | null {
  return items.find((item) => item.sectionId === selectedId) ?? items[0] ?? null;
}

export function planSubjectIds(section: Pick<TeacherLoadSectionDto, "slots">): string[] {
  return section.slots.filter((slot) => slot.inPlan).map((slot) => slot.subjectId);
}

export function togglePlanSubject(ids: readonly string[], subjectId: string): string[] {
  return ids.includes(subjectId) ? ids.filter((id) => id !== subjectId) : [...ids, subjectId];
}

export function samePlan(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

/** Materias del plan que hoy tienen docente y saldrían del plan. */
export function removedWithTeacher(
  section: Pick<TeacherLoadSectionDto, "slots">,
  draft: readonly string[],
): TeacherLoadSlotDto[] {
  return section.slots.filter(
    (slot) => slot.inPlan && slot.assignmentId && !draft.includes(slot.subjectId),
  );
}

export function slotKey(sectionId: string, subjectId: string) {
  return `${sectionId}:${subjectId}`;
}

/** Carga de un docente en la vista por docente. */
export function teacherLoadSummary(
  assignments: ReadonlyArray<{ sectionId: string; subjectId: string }>,
): string {
  const sections = new Set(assignments.map((item) => item.sectionId)).size;
  const subjects = assignments.length;
  return `${subjects} ${subjects === 1 ? "materia" : "materias"} · ${sections} ${sections === 1 ? "curso" : "cursos"}`;
}

/** Texto sin acentos ni mayúsculas para buscar materias. */
export function normalizePlanSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Asignaciones de un docente agrupadas por curso, en orden de aparición. */
export function teacherCourses<
  T extends { sectionId: string; gradeLevelName: string; sectionCode: string },
>(assignments: readonly T[]) {
  const courses: Array<{ sectionId: string; title: string; assignments: T[] }> = [];
  for (const item of assignments) {
    const course = courses.find((entry) => entry.sectionId === item.sectionId);
    if (course) course.assignments.push(item);
    else
      courses.push({
        sectionId: item.sectionId,
        title: `${item.gradeLevelName} ${item.sectionCode}`,
        assignments: [item],
      });
  }
  return courses;
}

/**
 * Materias que ofrece el plan del grado. Con el módulo de técnicas las técnicas se planifican en
 * Académico → Técnicas, así que solo se ofrecen las generales (más las técnicas que el plan ya
 * tenga, para poder quitarlas).
 */
export function planSelectableSubjects<T extends { id: string; isTechnical?: boolean }>(
  subjects: readonly T[],
  technicalHidden: boolean,
  draft: readonly string[],
): T[] {
  return technicalHidden
    ? [...subjects]
    : subjects.filter((subject) => !subject.isTechnical || draft.includes(subject.id));
}
