import type {
  ReinscriptionResult,
  ReinscriptionRuleDto,
  RecoveryStatus,
} from "../../reinscriptions/schemas/reinscription-schemas";
import { normalizeSearch, paginateRoster } from "./course-schemas";

/** Resultados que el encargado puede decidir. */
export type PromotionOption = "Promoted" | "PromotedWithPending" | "SpecialEvaluation" | "Repeats";

export interface PromotionFailedSubjectDto {
  subjectId: string;
  name: string;
  isTechnical: boolean;
  finalScore: number | null;
  recoveryStatus: RecoveryStatus | null;
}

export interface PromotionDecisionDto {
  result: PromotionOption;
  note: string | null;
  decidedByName: string;
  decidedAt: string;
}

export interface PromotionRowDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  fullName: string;
  suggestedResult: ReinscriptionResult;
  suggestionReason: string | null;
  failedSubjects: PromotionFailedSubjectDto[];
  decision: PromotionDecisionDto | null;
}

export interface CoursePromotionDto {
  sectionId: string;
  sectionName: string;
  gradeName: string;
  yearCode: string;
  yearClosed: boolean;
  canDecide: boolean;
  settings: ReinscriptionRuleDto;
  rows: PromotionRowDto[];
}

export interface SavePromotionDecisionRequest {
  result: PromotionOption;
  note: string;
}

export const PROMOTION_NOTE_MAX_LENGTH = 500;
export const COURSE_PROMOTION_PAGE_SIZE = 10;

const OPTION_LABELS: Record<PromotionOption, string> = {
  Promoted: "Promovido",
  PromotedWithPending: "Promovido con pendientes",
  SpecialEvaluation: "Evaluación especial",
  Repeats: "Repite",
};

/** Opciones disponibles según la regla del colegio; las desactivadas se ocultan. */
export function promotionOptions(
  settings: Pick<ReinscriptionRuleDto, "allowPendingSubjects" | "useSpecialEvaluation">,
): Array<{ value: PromotionOption; label: string }> {
  const options: PromotionOption[] = ["Promoted"];
  if (settings.allowPendingSubjects) options.push("PromotedWithPending");
  if (settings.useSpecialEvaluation) options.push("SpecialEvaluation");
  options.push("Repeats");
  return options.map((value) => ({ value, label: OPTION_LABELS[value] }));
}

export function isPromotionOption(result: ReinscriptionResult): result is PromotionOption {
  return result in OPTION_LABELS;
}

/** Faltan notas o recuperaciones: aún no se puede decidir. */
export function isAwaitingGrades(row: Pick<PromotionRowDto, "suggestedResult">): boolean {
  return row.suggestedResult === "Incomplete" || row.suggestedResult === "PendingRecovery";
}

export function awaitingGradesMessage(row: Pick<PromotionRowDto, "suggestedResult">): string {
  return row.suggestedResult === "PendingRecovery"
    ? "Faltan recuperaciones por registrar. Podrás decidir cuando estén completas."
    : "Faltan notas por publicar. Podrás decidir cuando estén completas.";
}

export function promotionSuggestionLabel(result: ReinscriptionResult): string {
  if (result === "PendingRecovery") return "Pendiente de recuperación";
  if (result === "Incomplete") return "Notas incompletas";
  return OPTION_LABELS[result as PromotionOption] ?? result;
}

export const PROMOTION_RESULT_VARIANT: Record<
  ReinscriptionResult,
  "success" | "warning" | "destructive" | "secondary"
> = {
  Promoted: "success",
  PromotedWithPending: "warning",
  SpecialEvaluation: "warning",
  PendingRecovery: "warning",
  Repeats: "destructive",
  Incomplete: "secondary",
};

/** Motivo de la sugerencia en español, a partir del código del backend. */
export function describeSuggestionReason(
  row: Pick<PromotionRowDto, "suggestionReason" | "failedSubjects">,
): string | null {
  const technical = row.failedSubjects.filter((subject) => subject.isTechnical);
  switch (row.suggestionReason) {
    case "CarriedSubjectFailed":
      return "Reprobó el examen de una asignatura pendiente del año anterior.";
    case "TechnicalSubjectFailed":
      return technical.length
        ? `Reprobó materia técnica: ${technical.map((subject) => subject.name).join(", ")}`
        : "Reprobó una materia técnica.";
    case "SpecialEvaluation":
      return "Tiene 1 o 2 materias reprobadas: corresponde evaluación especial.";
    case "TooManyFailedSubjects":
      return "Reprobó más materias de las que permite la regla del colegio.";
    default:
      return null;
  }
}

export interface PromotionDraft {
  result?: PromotionOption;
  note?: string;
}
export type PromotionDrafts = Record<string, PromotionDraft>;

export interface ResolvedPromotionRow {
  result: PromotionOption | null;
  note: string;
  dirty: boolean;
}

/** Selección actual: borrador, decisión guardada o la sugerencia si es una opción válida. */
export function resolvePromotionRow(
  row: PromotionRowDto,
  draft: PromotionDraft | undefined,
  available: readonly PromotionOption[],
): ResolvedPromotionRow {
  const saved = row.decision;
  const fallback =
    isPromotionOption(row.suggestedResult) && available.includes(row.suggestedResult)
      ? row.suggestedResult
      : null;
  const result = draft?.result ?? saved?.result ?? fallback;
  const note = draft?.note ?? saved?.note ?? "";
  const dirty = saved
    ? result !== saved.result || note.trim() !== (saved.note ?? "").trim()
    : draft?.result !== undefined || (draft?.note ?? "").trim() !== "";
  return { result, note, dirty };
}

export type PromotionBuild =
  { ok: true; request: SavePromotionDecisionRequest } | { ok: false; message: string };

export function buildPromotionRequest(resolved: ResolvedPromotionRow): PromotionBuild {
  if (!resolved.result) return { ok: false, message: "Elige un resultado." };
  const note = resolved.note.trim();
  if (note.length > PROMOTION_NOTE_MAX_LENGTH)
    return { ok: false, message: `La nota admite máximo ${PROMOTION_NOTE_MAX_LENGTH} caracteres.` };
  return { ok: true, request: { result: resolved.result, note } };
}

export function filterPromotionRows(rows: readonly PromotionRowDto[], query: string) {
  const search = normalizeSearch(query);
  return rows
    .filter(
      (row) =>
        !search ||
        [row.fullName, row.studentCode].some((value) => normalizeSearch(value).includes(search)),
    )
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "es", { numeric: true }));
}

export function paginatePromotionRows<T>(items: readonly T[], page: number) {
  return paginateRoster(items, page, COURSE_PROMOTION_PAGE_SIZE);
}

export function promotionSummary(rows: readonly PromotionRowDto[]) {
  return {
    total: rows.length,
    decided: rows.filter((row) => row.decision !== null).length,
    awaiting: rows.filter(isAwaitingGrades).length,
  };
}

/** Pestaña visible para el encargado del curso o quien administra estudiantes. */
export function canSeePromotionTab(course: { isLeader: boolean }, canManageStudents: boolean) {
  return course.isLeader || canManageStudents;
}

export type PromotionFilter = "all" | "undecided" | "decided" | "blocked";

export const PROMOTION_FILTER_LABELS: Record<PromotionFilter, string> = {
  all: "Todos",
  undecided: "Por decidir",
  decided: "Decididos",
  blocked: "Bloqueados",
};

/** Resultado vigente: la decisión del tutor o, si no hay, la sugerencia del sistema. */
export function effectiveResult(row: Pick<PromotionRowDto, "decision" | "suggestedResult">) {
  return row.decision?.result ?? row.suggestedResult;
}

export function matchesPromotionFilter(row: PromotionRowDto, filter: PromotionFilter): boolean {
  switch (filter) {
    case "decided":
      return row.decision !== null;
    case "blocked":
      return isAwaitingGrades(row);
    case "undecided":
      return row.decision === null && !isAwaitingGrades(row);
    default:
      return true;
  }
}

export interface PromotionCounts {
  all: number;
  undecided: number;
  decided: number;
  blocked: number;
  results: Record<PromotionOption, number>;
}

/** Conteos de toda la lista; los bloqueados no cuentan en ningún resultado. */
export function promotionCounts(rows: readonly PromotionRowDto[]): PromotionCounts {
  const counts: PromotionCounts = {
    all: rows.length,
    undecided: 0,
    decided: 0,
    blocked: 0,
    results: { Promoted: 0, PromotedWithPending: 0, SpecialEvaluation: 0, Repeats: 0 },
  };
  for (const row of rows) {
    if (row.decision) counts.decided += 1;
    if (isAwaitingGrades(row)) {
      counts.blocked += 1;
      continue;
    }
    if (!row.decision) counts.undecided += 1;
    const result = effectiveResult(row);
    if (isPromotionOption(result)) counts.results[result] += 1;
  }
  return counts;
}

/** Filas cuya sugerencia se puede aceptar con un clic: sin decidir, sin bloqueo y con opción activa. */
export function acceptableRows(
  rows: readonly PromotionRowDto[],
  available: readonly PromotionOption[],
): PromotionRowDto[] {
  return rows.filter(
    (row) =>
      row.decision === null &&
      !isAwaitingGrades(row) &&
      isPromotionOption(row.suggestedResult) &&
      available.includes(row.suggestedResult),
  );
}

export function filterPromotionList(
  rows: readonly PromotionRowDto[],
  query: string,
  filter: PromotionFilter,
) {
  return filterPromotionRows(
    rows.filter((row) => matchesPromotionFilter(row, filter)),
    query,
  );
}

export const PROMOTION_OPTION_LABELS: Record<PromotionOption, { long: string; short: string }> = {
  Promoted: { long: "Promovido", short: "Promovido" },
  PromotedWithPending: { long: "Con pendientes", short: "Pendientes" },
  SpecialEvaluation: { long: "Eval. especial", short: "Eval. esp." },
  Repeats: { long: "Repite", short: "Repite" },
};

/** Motivo breve para la fila; cae a las materias reprobadas o a «Cumplió con todos los requisitos». */
export function promotionReasonText(
  row: Pick<
    PromotionRowDto,
    "suggestionReason" | "failedSubjects" | "decision" | "suggestedResult"
  >,
): string | null {
  const coded = describeSuggestionReason(row);
  if (coded) return coded;
  if (row.failedSubjects.length > 0)
    return `Reprobó: ${row.failedSubjects.map((subject) => subject.name).join(", ")}`;
  return effectiveResult(row) === "Promoted" ? "Cumplió con todos los requisitos" : null;
}

export function blockedTitle(row: Pick<PromotionRowDto, "suggestedResult">): string {
  return row.suggestedResult === "PendingRecovery"
    ? "Bloqueado: Recuperación pendiente"
    : "Bloqueado: Notas incompletas";
}

export function formatDecidedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date
    .toLocaleDateString("es-DO", { day: "numeric", month: "short" })
    .replace(/\./g, "")
    .trim();
}

/** Ventana de páginas con puntos suspensivos: 1 … 4 5 6 … 12. */
export function pageWindow(page: number, pages: number): Array<number | "gap-start" | "gap-end"> {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
  const items: Array<number | "gap-start" | "gap-end"> = [1];
  const from = Math.max(2, page - 1);
  const to = Math.min(pages - 1, page + 1);
  if (from > 2) items.push("gap-start");
  for (let value = from; value <= to; value += 1) items.push(value);
  if (to < pages - 1) items.push("gap-end");
  items.push(pages);
  return items;
}

export function promotionTitle(
  data: Pick<CoursePromotionDto, "gradeName" | "sectionName" | "yearCode">,
) {
  const course = data.sectionName.includes(data.gradeName)
    ? data.sectionName
    : `${data.gradeName} ${data.sectionName}`;
  return { short: course, full: `Promoción · ${course} · ${data.yearCode}` };
}

export function promotionRangeLabel(page: { start: number; total: number; items: unknown[] }) {
  if (page.total === 0) return "Sin estudiantes";
  return `Mostrando ${page.start + 1}–${page.start + page.items.length} de ${page.total} estudiantes`;
}
