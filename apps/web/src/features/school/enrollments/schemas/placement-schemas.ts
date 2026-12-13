import type { ProblemDetails, SchoolShift } from "@/lib/api/types";

export type PlacementSource = "Reinscription" | "Admission";
export type PlacementResult = "Promoted" | "PendingRecovery" | "Repeats";

export const PLACEMENT_MAX_ITEMS = 1000;

export interface PlacementCandidateDto {
  studentId: string;
  studentCode: string;
  studentFullName: string;
  source: PlacementSource;
  gradeLevelId: string;
  gradeLevelName: string;
  isRepeatingGrade: boolean;
  promotionResult: PlacementResult | null;
  previousSchoolName: string | null;
}

export interface PlacementSectionDto {
  sectionId: string;
  sectionCode: string;
  gradeLevelId: string;
  gradeLevelName: string;
  shift: SchoolShift;
  capacity: number;
  activeCount: number;
}

export interface PlacementOverviewDto {
  academicYearId: string;
  academicYearCode: string;
  isClosed: boolean;
  placedCount: number;
  candidates: PlacementCandidateDto[];
  sections: PlacementSectionDto[];
}

export interface PlacementItemRequest {
  studentId: string;
  sectionId: string;
}

export interface SavePlacementsRequest {
  academicYearId: string;
  items: PlacementItemRequest[];
}

export interface SavePlacementsResultDto {
  placedCount: number;
  overview: PlacementOverviewDto;
}

/** Borradores locales: estudiante -> sección elegida. */
export type PlacementDrafts = Readonly<Record<string, string>>;

export interface PlacementGradeGroup {
  gradeLevelId: string;
  gradeLevelName: string;
  candidates: PlacementCandidateDto[];
  sections: PlacementSectionDto[];
}

export const PLACEMENT_SOURCE_META: Record<
  PlacementSource,
  { label: string; variant: "default" | "outline" }
> = {
  Reinscription: { label: "Reinscrito", variant: "default" },
  Admission: { label: "Nuevo ingreso", variant: "outline" },
};

export const PLACEMENT_RESULT_META: Record<
  PlacementResult,
  { label: string; variant: "success" | "warning" | "destructive" }
> = {
  Promoted: { label: "Promovido", variant: "success" },
  PendingRecovery: { label: "Pendiente de recuperación", variant: "warning" },
  Repeats: { label: "Repite", variant: "destructive" },
};

const SHIFT_LABELS: Record<SchoolShift, string> = {
  Morning: "Matutina",
  Afternoon: "Vespertina",
  FullDay: "Jornada extendida",
};

export function placementShiftLabel(shift: SchoolShift) {
  return SHIFT_LABELS[shift] ?? shift;
}

const PROBLEM_MESSAGES: Record<string, string> = {
  "Placement.InvalidYear": "El año escolar seleccionado ya no existe.",
  "Placement.NotCandidate":
    "Alguno de los estudiantes ya tiene sección o ya no está pendiente de ubicación.",
  "Placement.InvalidSection": "Alguna de las secciones elegidas no existe en este año escolar.",
  "Placement.GradeMismatch":
    "Alguna de las secciones elegidas no corresponde al grado del estudiante.",
  "Enrollment.SectionCapacityExceeded":
    "Alguna sección no tiene cupos suficientes para completar la ubicación.",
  "AcademicYear.Closed": "El año escolar está cerrado y no admite ubicaciones.",
  "Placement.InvalidBatch": `Cada ubicación debe incluir entre 1 y ${PLACEMENT_MAX_ITEMS} estudiantes, sin repetir.`,
};

/** Errores tras los cuales el estado local pudo quedar desactualizado. */
const STALE_PROBLEMS = new Set([
  "Placement.NotCandidate",
  "Placement.InvalidSection",
  "Placement.GradeMismatch",
  "Enrollment.SectionCapacityExceeded",
]);

/** Traduce los códigos de error de ubicación a un detalle en español. */
export function localizePlacementProblem(problem: ProblemDetails): ProblemDetails {
  const message = PROBLEM_MESSAGES[problem.title];
  return message ? { ...problem, detail: message } : problem;
}

export function isStalePlacementProblem(problem: ProblemDetails) {
  return STALE_PROBLEMS.has(problem.title);
}

const byName = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });

export function placementSectionLabel(section: PlacementSectionDto) {
  return `${section.gradeLevelName} ${section.sectionCode}`;
}

/** Agrupa candidatos por grado (con las secciones de ese grado), ordenados por nombre. */
export function groupPlacementByGrade(overview: PlacementOverviewDto): PlacementGradeGroup[] {
  const groups = new Map<string, PlacementGradeGroup>();
  for (const candidate of overview.candidates) {
    const group = groups.get(candidate.gradeLevelId) ?? {
      gradeLevelId: candidate.gradeLevelId,
      gradeLevelName: candidate.gradeLevelName,
      candidates: [],
      sections: sectionsOfGrade(overview.sections, candidate.gradeLevelId),
    };
    group.candidates.push(candidate);
    groups.set(candidate.gradeLevelId, group);
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      candidates: [...group.candidates].sort((a, b) =>
        byName(a.studentFullName, b.studentFullName),
      ),
    }))
    .sort((a, b) => byName(a.gradeLevelName, b.gradeLevelName));
}

export function sectionsOfGrade(sections: readonly PlacementSectionDto[], gradeLevelId: string) {
  return sections
    .filter((section) => section.gradeLevelId === gradeLevelId)
    .sort((a, b) => byName(a.sectionCode, b.sectionCode));
}

/** Todas las secciones agrupadas por grado, para las tarjetas de cupos. */
export function groupSectionsByGrade(sections: readonly PlacementSectionDto[]) {
  const grades = new Map<string, { gradeLevelId: string; gradeLevelName: string }>();
  for (const section of sections)
    grades.set(section.gradeLevelId, {
      gradeLevelId: section.gradeLevelId,
      gradeLevelName: section.gradeLevelName,
    });
  return [...grades.values()]
    .sort((a, b) => byName(a.gradeLevelName, b.gradeLevelName))
    .map((grade) => ({ ...grade, sections: sectionsOfGrade(sections, grade.gradeLevelId) }));
}

/** Cantidad de estudiantes en borrador por sección. */
export function countDrafts(drafts: PlacementDrafts): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const sectionId of Object.values(drafts)) counts[sectionId] = (counts[sectionId] ?? 0) + 1;
  return counts;
}

/** Cupos libres tras descontar los borradores (nunca menor que cero). */
export function remainingSeats(
  section: PlacementSectionDto,
  counts: Readonly<Record<string, number>>,
) {
  return Math.max(0, section.capacity - section.activeCount - (counts[section.sectionId] ?? 0));
}

/** Porcentaje de ocupación (0-100) incluyendo borradores. */
export function occupancyPercent(
  section: PlacementSectionDto,
  counts: Readonly<Record<string, number>>,
) {
  if (section.capacity <= 0) return 100;
  const used = section.activeCount + (counts[section.sectionId] ?? 0);
  return Math.min(100, Math.round((used / section.capacity) * 100));
}

function withoutStudents(drafts: PlacementDrafts, studentIds: ReadonlySet<string>) {
  return Object.fromEntries(Object.entries(drafts).filter(([id]) => !studentIds.has(id)));
}

export interface AssignResult {
  drafts: PlacementDrafts;
  error: string | null;
}

/** Asigna (o quita con sectionId vacío) un borrador, bloqueando secciones sin cupo. */
export function assignPlacement(
  drafts: PlacementDrafts,
  overview: PlacementOverviewDto,
  studentId: string,
  sectionId: string,
): AssignResult {
  if (!sectionId) return { drafts: withoutStudents(drafts, new Set([studentId])), error: null };
  const candidate = overview.candidates.find((item) => item.studentId === studentId);
  const section = overview.sections.find((item) => item.sectionId === sectionId);
  if (!candidate || !section || section.gradeLevelId !== candidate.gradeLevelId)
    return { drafts, error: "La sección elegida no corresponde al grado del estudiante." };
  const counts = countDrafts(withoutStudents(drafts, new Set([studentId])));
  if (remainingSeats(section, counts) <= 0)
    return { drafts, error: `${placementSectionLabel(section)} no tiene cupos disponibles.` };
  return { drafts: { ...drafts, [studentId]: sectionId }, error: null };
}

export interface DistributeResult {
  drafts: PlacementDrafts;
  unassigned: number;
}

/** Llena las secciones del grado en orden según sus cupos libres; solo borradores locales. */
export function distributePlacement(
  drafts: PlacementDrafts,
  overview: PlacementOverviewDto,
  gradeLevelId: string,
  studentIds: readonly string[],
): DistributeResult {
  const valid = new Set(
    overview.candidates
      .filter((item) => item.gradeLevelId === gradeLevelId)
      .map((item) => item.studentId),
  );
  const targets = studentIds.filter((id) => valid.has(id));
  const next: Record<string, string> = withoutStudents(drafts, new Set(targets));
  const counts = countDrafts(next);
  const sections = sectionsOfGrade(overview.sections, gradeLevelId);
  let index = 0;
  let unassigned = 0;
  for (const studentId of targets) {
    while (index < sections.length && remainingSeats(sections[index]!, counts) <= 0) index += 1;
    const section = sections[index];
    if (!section) {
      unassigned += 1;
      continue;
    }
    next[studentId] = section.sectionId;
    counts[section.sectionId] = (counts[section.sectionId] ?? 0) + 1;
  }
  return { drafts: next, unassigned };
}

/** Quita los borradores de un grado. */
export function clearGradeDrafts(
  drafts: PlacementDrafts,
  overview: PlacementOverviewDto,
  gradeLevelId: string,
): PlacementDrafts {
  return withoutStudents(
    drafts,
    new Set(
      overview.candidates
        .filter((item) => item.gradeLevelId === gradeLevelId)
        .map((item) => item.studentId),
    ),
  );
}

/** Descarta borradores que ya no son válidos tras recargar los datos. */
export function pruneDrafts(
  drafts: PlacementDrafts,
  overview: PlacementOverviewDto,
): PlacementDrafts {
  const next: Record<string, string> = {};
  const counts: Record<string, number> = {};
  for (const candidate of overview.candidates) {
    const sectionId = drafts[candidate.studentId];
    const section = overview.sections.find((item) => item.sectionId === sectionId);
    if (!section || section.gradeLevelId !== candidate.gradeLevelId) continue;
    if (remainingSeats(section, counts) <= 0) continue;
    next[candidate.studentId] = section.sectionId;
    counts[section.sectionId] = (counts[section.sectionId] ?? 0) + 1;
  }
  return next;
}

/** Cuerpo del POST: nunca incluye datos de institución. */
export function buildSavePlacementsRequest(
  overview: PlacementOverviewDto,
  drafts: PlacementDrafts,
): SavePlacementsRequest {
  return {
    academicYearId: overview.academicYearId,
    items: overview.candidates
      .filter((candidate) => drafts[candidate.studentId])
      .map((candidate) => ({
        studentId: candidate.studentId,
        sectionId: drafts[candidate.studentId]!,
      })),
  };
}

export function placementSummaryLabel(overview: PlacementOverviewDto) {
  return `${overview.candidates.length} por ubicar · ${overview.placedCount} ya ubicados`;
}

export function placementStudentsLabel(count: number) {
  return `${count} ${count === 1 ? "estudiante" : "estudiantes"}`;
}
