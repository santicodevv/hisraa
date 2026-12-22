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
  /** Técnica que se copia del año anterior (solo con el módulo de técnicas). */
  technicalTrackId?: string | null;
  technicalTrackName?: string | null;
  /** La técnica copiada no tiene plan en el grado nuevo. */
  technicalTrackWithoutPlan?: boolean;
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

/** Cuerpo del POST: ubica a los estudiantes elegidos en un solo curso; nunca incluye datos de institución. */
export function buildCoursePlacementRequest(
  academicYearId: string,
  sectionId: string,
  studentIds: readonly string[],
): SavePlacementsRequest {
  return { academicYearId, items: studentIds.map((studentId) => ({ studentId, sectionId })) };
}

export function placementStudentsLabel(count: number) {
  return `${count} ${count === 1 ? "estudiante" : "estudiantes"}`;
}
