export const PENDING_EXAMS_HREF = "/academic/pending-exams";
/** La sección la ve quien ve Cursos; el servicio limita al docente a sus materias. */
export const PENDING_EXAMS_PERMISSION = "institution.academic.courses.read";
export const PENDING_EXAMS_PAGE_SIZE = 10;

export type PendingExamStatus = "Pending" | "Passed" | "Failed";
export type PendingExamStatusFilter = "all" | PendingExamStatus;

export interface PendingExamAttemptDto {
  number: number;
  score: number | null;
  recordedAt: string | null;
  recordedByName: string | null;
  grantReason: string | null;
  grantedByName: string | null;
}

export interface PendingExamItemDto {
  sourceEnrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  currentSectionLabel: string | null;
  subjectId: string;
  subjectName: string;
  originGradeName: string;
  originYearCode: string;
  minPassingScore: number;
  status: PendingExamStatus;
  attempts: PendingExamAttemptDto[];
  canRecord: boolean;
  canGrantRetry: boolean;
}

export interface PendingExamListDto {
  academicYearId: string | null;
  academicYearCode: string | null;
  yearClosed: boolean;
  isAdministration: boolean;
  total: number;
  page: number;
  pageSize: number;
  pendingCount: number;
  passedCount: number;
  failedCount: number;
  items: PendingExamItemDto[];
}

export interface PendingExamListQuery {
  academicYearId?: string | null;
  search?: string;
  status?: PendingExamStatusFilter;
  page?: number;
}

export interface CarriedSubjectResultDto {
  subjectName: string;
  status: PendingExamStatus;
  examScore: number | null;
  attempt: number;
}

export const PENDING_EXAM_STATUS_META: Record<
  PendingExamStatus,
  { label: string; tone: "warning" | "success" | "error" }
> = {
  Pending: { label: "Pendiente", tone: "warning" },
  Passed: { label: "Aprobado", tone: "success" },
  Failed: { label: "Reprobado", tone: "error" },
};

export const PENDING_EXAM_FILTERS: ReadonlyArray<{
  value: PendingExamStatusFilter;
  label: string;
}> = [
  { value: "all", label: "Todos" },
  { value: "Pending", label: "Pendientes" },
  { value: "Failed", label: "Reprobados" },
  { value: "Passed", label: "Aprobados" },
];

export function pendingExamQueryString(query: PendingExamListQuery): string {
  const params = new URLSearchParams();
  if (query.academicYearId) params.set("academicYearId", query.academicYearId);
  const search = query.search?.trim();
  if (search) params.set("search", search.slice(0, 100));
  if (query.status && query.status !== "all") params.set("status", query.status);
  params.set("page", String(Math.max(1, query.page ?? 1)));
  params.set("pageSize", String(PENDING_EXAMS_PAGE_SIZE));
  return params.toString();
}

export function filterCount(
  list: PendingExamListDto | null,
  filter: PendingExamStatusFilter,
): number {
  if (!list) return 0;
  const { pendingCount, passedCount, failedCount } = list;
  return filter === "all"
    ? pendingCount + passedCount + failedCount
    : filter === "Pending"
      ? pendingCount
      : filter === "Passed"
        ? passedCount
        : failedCount;
}

export const pendingExamKey = (
  item: Pick<PendingExamItemDto, "sourceEnrollmentId" | "subjectId">,
) => `${item.sourceEnrollmentId}:${item.subjectId}`;

/** Intento en curso: el último registrado o el 1 si todavía no hay ninguno. */
export function currentAttempt(item: PendingExamItemDto): PendingExamAttemptDto | null {
  return item.attempts.at(-1) ?? null;
}

export function currentAttemptNumber(item: PendingExamItemDto): number {
  return currentAttempt(item)?.number ?? 1;
}

/** Valor del campo de nota: el borrador o la nota del intento en curso. */
export function scoreInputValue(item: PendingExamItemDto, draft: string | undefined): string {
  if (draft !== undefined) return draft;
  const score = currentAttempt(item)?.score;
  return score === null || score === undefined ? "" : String(score);
}

export type ScoreParse = { ok: true; score: number } | { ok: false; message: string };

export function parseExamScore(input: string): ScoreParse {
  const text = input.trim().replace(",", ".");
  if (!text) return { ok: false, message: "Escribe la nota del examen." };
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text))
    return { ok: false, message: "La nota debe estar entre 0 y 100." };
  const score = Number(text);
  return score >= 0 && score <= 100
    ? { ok: true, score }
    : { ok: false, message: "La nota debe estar entre 0 y 100." };
}

export const RETRY_REASON_MAX = 300;

export function validateRetryReason(reason: string): string | null {
  const length = reason.trim().length;
  if (length < 3) return "Escribe el motivo de la nueva oportunidad (mínimo 3 caracteres).";
  if (length > RETRY_REASON_MAX) return `El motivo admite hasta ${RETRY_REASON_MAX} caracteres.`;
  return null;
}

export function describeAttempt(attempt: PendingExamAttemptDto, minPassingScore: number): string {
  const head = `Intento ${attempt.number}`;
  if (attempt.score === null) return `${head}: sin nota`;
  const verdict = attempt.score >= minPassingScore ? "aprobado" : "reprobado";
  return `${head}: ${formatScore(attempt.score)} (${verdict})`;
}

export function formatScore(score: number): string {
  return Number.isInteger(score) ? String(score) : score.toFixed(2).replace(/0$/, "");
}
