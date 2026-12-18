import type { ProblemDetails } from "@/lib/api/types";
import {
  RECOVERY_STATUS_META,
  describeRecoveryFormulas,
  formatRecoveryInput,
  localizeReinscriptionProblem,
  parseRecoveryScore,
  type RecoveryStatus,
} from "../../reinscriptions/schemas/reinscription-schemas";

export { RECOVERY_STATUS_META, describeRecoveryFormulas };

export interface CourseRecoveryRowDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  finalScore: number;
  completiveScore: number | null;
  extraordinaryScore: number | null;
  recoveryStatus: RecoveryStatus;
  recoveryScore: number | null;
}

export interface CourseSubjectRecoveryDto {
  sectionId: string;
  subjectId: string;
  subjectName: string;
  isTechnical: boolean;
  academicYearId: string;
  academicYearCode: string;
  yearClosed: boolean;
  minPassingScore: number;
  canManage: boolean;
  rows: CourseRecoveryRowDto[];
}

export interface RecordCourseRecoveryRequest {
  completiveScore: number | null;
  extraordinaryScore: number | null;
}

export interface CourseRecoveryDraft {
  completive?: string;
  extraordinary?: string;
}

export type CourseRecoveryDrafts = Record<string, CourseRecoveryDraft>;

export function canEnterCourseCompletive(row: CourseRecoveryRowDto): boolean {
  return row.recoveryStatus !== "NotRequired";
}

export function canEnterCourseExtraordinary(row: CourseRecoveryRowDto): boolean {
  return (
    row.recoveryStatus === "PendingExtraordinary" ||
    row.extraordinaryScore !== null ||
    row.recoveryStatus === "Failed"
  );
}

export function resolveCourseRecoveryInputs(
  row: CourseRecoveryRowDto,
  draft: CourseRecoveryDraft | undefined,
): { completive: string; extraordinary: string } {
  return {
    completive: draft?.completive ?? formatRecoveryInput(row.completiveScore),
    extraordinary: draft?.extraordinary ?? formatRecoveryInput(row.extraordinaryScore),
  };
}

export type CourseRecoveryBuild =
  | { ok: true; request: RecordCourseRecoveryRequest; changed: boolean }
  | { ok: false; message: string };

export function buildCourseRecoveryRequest(
  row: CourseRecoveryRowDto,
  draft: CourseRecoveryDraft | undefined,
): CourseRecoveryBuild {
  const inputs = resolveCourseRecoveryInputs(row, draft);
  const completive = parseRecoveryScore(inputs.completive);
  const extraordinary = parseRecoveryScore(inputs.extraordinary);
  if (completive === undefined || extraordinary === undefined) {
    return { ok: false, message: "Indica una nota válida entre 0 y 100." };
  }
  if (completive === null && extraordinary !== null) {
    return {
      ok: false,
      message: "Registra primero la nota de la completiva antes de la extraordinaria.",
    };
  }
  const changed = completive !== row.completiveScore || extraordinary !== row.extraordinaryScore;
  return {
    ok: true,
    request: { completiveScore: completive, extraordinaryScore: extraordinary },
    changed,
  };
}

const COURSE_RECOVERY_PROBLEMS: Record<string, string> = {
  "Recovery.Forbidden":
    "Solo el docente asignado a esta materia o la administración pueden registrar recuperaciones.",
  "Recovery.SubjectNotFound": "La materia no existe en esta institución.",
};

export function localizeCourseRecoveryProblem(problem: ProblemDetails): ProblemDetails {
  const custom = COURSE_RECOVERY_PROBLEMS[problem.title];
  if (custom) return { ...problem, detail: custom };
  return localizeReinscriptionProblem(problem);
}
