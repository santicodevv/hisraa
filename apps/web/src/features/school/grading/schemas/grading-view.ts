import {
  GRADING_PERIODS,
  type GradeDraftRow,
  type GradingPeriod,
  type TeacherGradeRowDto,
} from "./grading-types";

export const normalizeGradingText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim();
export function matchesGradingQuery(text: string, query: string) {
  const normalized = normalizeGradingText(text);
  return normalizeGradingText(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => normalized.includes(term));
}
export function gradingPeriod(value?: string): GradingPeriod {
  return GRADING_PERIODS.includes(value as GradingPeriod) ? (value as GradingPeriod) : "P1";
}
export function projectGradeDrafts(
  rows: readonly TeacherGradeRowDto[],
  drafts: Record<string, string>,
) {
  return rows.map((row) => {
    const scoreInput =
      !row.isLocked && !row.ownershipBlocked && row.enrollmentId in drafts
        ? drafts[row.enrollmentId]
        : row.numericScore === null
          ? ""
          : String(row.numericScore);
    const isDirty =
      !row.isLocked &&
      !row.ownershipBlocked &&
      (scoreInput.trim() === ""
        ? row.numericScore !== null
        : !Number.isFinite(Number(scoreInput)) || Number(scoreInput) !== row.numericScore);
    return { ...row, scoreInput, isDirty };
  });
}

/** Nota válida de captura: número finito entre 0 y 100. */
export function parseGradeInput(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : null;
}

export type GradeRowState = "blocked" | "invalid" | "dirty" | "published" | "saved" | "empty";

export const GRADE_ROW_STATE_LABELS: Record<GradeRowState, string> = {
  blocked: "Sin acceso",
  invalid: "Nota inválida",
  dirty: "Sin guardar",
  published: "Publicada",
  saved: "Guardada",
  empty: "Sin nota",
};

export function gradeRowState(row: GradeDraftRow): GradeRowState {
  if (row.ownershipBlocked) return "blocked";
  if (row.isDirty)
    return row.scoreInput.trim() && parseGradeInput(row.scoreInput) === null ? "invalid" : "dirty";
  if (row.isLocked) return "published";
  return row.numericScore !== null ? "saved" : "empty";
}

/** Resultado de la nota visible (incluye borradores) frente a la mínima aprobatoria. */
export function gradeOutcome(scoreInput: string, minPassing: number | undefined) {
  const value = parseGradeInput(scoreInput);
  if (value === null || minPassing === undefined) return null;
  return value >= minPassing ? "pass" : "fail";
}

export const GRADING_FILTERS = ["all", "pending", "dirty", "failing"] as const;
export type GradingFilter = (typeof GRADING_FILTERS)[number];
export const GRADING_FILTER_LABELS: Record<GradingFilter, string> = {
  all: "Todos",
  pending: "Sin nota",
  dirty: "Sin guardar",
  failing: "Reprobados",
};

/**
 * Los filtros "Sin nota" y "Reprobados" usan la nota guardada para que una fila no
 * desaparezca mientras el docente escribe.
 */
export function matchesGradingFilter(
  row: GradeDraftRow,
  filter: GradingFilter,
  minPassing: number | undefined,
) {
  if (filter === "all") return true;
  if (row.ownershipBlocked) return false;
  if (filter === "dirty") return row.isDirty;
  if (filter === "pending") return row.numericScore === null;
  return minPassing !== undefined && row.numericScore !== null && row.numericScore < minPassing;
}

export function summarizeGradeRows(rows: readonly GradeDraftRow[], minPassing?: number) {
  const own = rows.filter((row) => !row.ownershipBlocked);
  const scored = own.filter((row) => row.numericScore !== null);
  const total = scored.reduce((sum, row) => sum + (row.numericScore ?? 0), 0);
  return {
    total: own.length,
    graded: scored.length,
    counts: Object.fromEntries(
      GRADING_FILTERS.map((filter) => [
        filter,
        rows.filter((row) => matchesGradingFilter(row, filter, minPassing)).length,
      ]),
    ) as Record<GradingFilter, number>,
    average: scored.length ? Math.round((total / scored.length) * 10) / 10 : null,
  };
}
