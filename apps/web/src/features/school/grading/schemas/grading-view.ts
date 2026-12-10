import { z } from "zod";
import { GRADING_PERIODS, type GradingPeriod, type TeacherGradeRowDto } from "./grading-types";

export const periodCorrectionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Explica la corrección con al menos 5 caracteres.")
    .max(400, "El motivo no puede exceder 400 caracteres."),
});
export type PeriodCorrectionValues = z.infer<typeof periodCorrectionSchema>;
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
export function gradingHref(assignmentId: string, period: string) {
  return `/grading/${encodeURIComponent(assignmentId)}?period=${encodeURIComponent(period)}`;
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
