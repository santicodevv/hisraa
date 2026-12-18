import { z } from "zod";
import type { AcademicYearDto, ProblemDetails } from "@/lib/api/types";
import type { DocumentRequirementDto } from "../../admissions/schemas/admission-schemas";

export type ReinscriptionResult =
  | "Promoted"
  | "PromotedWithPending"
  | "PendingRecovery"
  | "Repeats"
  | "Incomplete"
  | "SpecialEvaluation";
export type DecisionSource = "Suggestion" | "Leader";
export type ReinscriptionStatus = "Reinscribed" | "NotReturning";
export type ReinscriptionDecisionFilter = "all" | ReinscriptionStatus | "Undecided";
export type ReinscriptionResultFilter = "all" | ReinscriptionResult;
export type DecidedResult = Exclude<ReinscriptionResult, "Incomplete">;

export type RecoveryStatus =
  "PendingCompletive" | "PendingExtraordinary" | "Recovered" | "Failed" | "NotRequired";

export const REINSCRIPTION_PERIODS_TOTAL = 4;
export const REINSCRIPTION_MAX_ITEMS = 1000;

export interface ReinscriptionRuleDto {
  allowPendingSubjects: boolean;
  maxPendingSubjects: number;
  useSpecialEvaluation: boolean;
  technicalFailureRepeats: boolean;
  isDefault: boolean;
}

/** Cuerpo de PUT /api/tenant/reinscriptions/rule (los cuatro campos son obligatorios). */
export type UpdateReinscriptionRuleRequest = Omit<ReinscriptionRuleDto, "isDefault">;

export interface ReinscriptionSubjectDto {
  subjectId: string;
  subjectName: string;
  finalScore: number | null;
  publishedPeriods: number;
  isFailed: boolean;
  completiveScore: number | null;
  extraordinaryScore: number | null;
  recoveryStatus: RecoveryStatus | null;
  recoveryScore: number | null;
  isTechnical: boolean;
}

export type PendingExamStatus = "Pending" | "Passed" | "Failed";

/** Asignatura que el estudiante debe del año anterior. */
export interface CarriedSubjectDto {
  sourceEnrollmentId: string;
  subjectId: string;
  subjectName: string;
  originGradeName: string;
  originYearCode: string;
  minPassingScore: number;
  examScore: number | null;
  status: PendingExamStatus;
}

export interface ReinscriptionRowDto {
  sourceEnrollmentId: string;
  studentId: string;
  studentCode: string;
  studentFullName: string;
  sourceSectionId: string;
  sourceSectionLabel: string;
  sourceGradeLevelId: string;
  sourceGradeLevelName: string;
  failedSubjectsCount: number;
  incompleteSubjectsCount: number;
  computedResult: ReinscriptionResult;
  suggestedGradeLevelId: string | null;
  subjects: ReinscriptionSubjectDto[];
  pendingSubjectIds: string[];
  carriedSubjects: CarriedSubjectDto[];
  reinscriptionId: string | null;
  status: ReinscriptionStatus | null;
  finalResult: ReinscriptionResult | null;
  targetGradeLevelId: string | null;
  receivedRequirementIds: string[];
  notes: string | null;
  suggestedResult: ReinscriptionResult;
  suggestionReason: string | null;
  decisionSource: DecisionSource;
  leaderNote: string | null;
}

export interface ReinscriptionOverviewDto {
  sourceAcademicYearId: string;
  targetAcademicYearId: string;
  minPassingScore: number;
  rule: ReinscriptionRuleDto;
  rows: ReinscriptionRowDto[];
}

export interface SaveReinscriptionsResultDto {
  savedCount: number;
  overview: ReinscriptionOverviewDto;
}

export interface ReinscriptionItemRequest {
  sourceEnrollmentId: string;
  status: ReinscriptionStatus;
  finalResult?: ReinscriptionResult;
  targetGradeLevelId?: string;
  receivedRequirementIds?: string[];
  notes?: string;
}

export interface SaveReinscriptionsRequest {
  sourceAcademicYearId: string;
  targetAcademicYearId: string;
  items: ReinscriptionItemRequest[];
}

export const REINSCRIPTION_RESULT_META: Record<
  ReinscriptionResult,
  {
    label: string;
    summaryLabel: string;
    variant: "success" | "warning" | "destructive" | "secondary";
  }
> = {
  Promoted: { label: "Promovido", summaryLabel: "Promovidos", variant: "success" },
  PromotedWithPending: {
    label: "Promovido con pendientes",
    summaryLabel: "Promovidos con pendientes",
    variant: "warning",
  },
  PendingRecovery: {
    label: "Pendiente",
    summaryLabel: "Pendientes de recuperación",
    variant: "warning",
  },
  Repeats: { label: "Repite", summaryLabel: "Repiten", variant: "destructive" },
  Incomplete: { label: "Incompleto", summaryLabel: "Notas incompletas", variant: "secondary" },
  SpecialEvaluation: {
    label: "Evaluación especial",
    summaryLabel: "Evaluación especial",
    variant: "warning",
  },
};

export const RECOVERY_STATUS_META: Record<
  RecoveryStatus,
  { label: string; variant: "success" | "warning" | "destructive" | "secondary" }
> = {
  PendingCompletive: { label: "Completiva pendiente", variant: "warning" },
  PendingExtraordinary: { label: "Extraordinaria pendiente", variant: "warning" },
  Recovered: { label: "Recuperada", variant: "success" },
  Failed: { label: "Reprobada", variant: "destructive" },
  NotRequired: { label: "No aplica (ya repite)", variant: "secondary" },
};

export const REINSCRIPTION_RESULT_ORDER: ReinscriptionResult[] = [
  "Promoted",
  "PromotedWithPending",
  "PendingRecovery",
  "Repeats",
  "SpecialEvaluation",
  "Incomplete",
];

export const REINSCRIPTION_DECIDED_RESULT_OPTIONS: Array<{ value: DecidedResult; label: string }> =
  [
    { value: "Promoted", label: "Promovido" },
    { value: "PromotedWithPending", label: "Promovido con pendientes" },
    { value: "PendingRecovery", label: "Pendiente de recuperación" },
    { value: "SpecialEvaluation", label: "Evaluación especial" },
    { value: "Repeats", label: "Repite el grado" },
  ];

export const REINSCRIPTION_RESULT_FILTER_OPTIONS: Array<{
  value: ReinscriptionResultFilter;
  label: string;
}> = [
  { value: "all", label: "Todos los resultados" },
  { value: "Promoted", label: "Promovidos" },
  { value: "PromotedWithPending", label: "Promovidos con pendientes" },
  { value: "PendingRecovery", label: "Pendientes de recuperación" },
  { value: "Repeats", label: "Repiten" },
  { value: "SpecialEvaluation", label: "Evaluación especial" },
  { value: "Incomplete", label: "Notas incompletas" },
];

export const REINSCRIPTION_DECISION_FILTER_OPTIONS: Array<{
  value: ReinscriptionDecisionFilter;
  label: string;
}> = [
  { value: "all", label: "Todas las decisiones" },
  { value: "Undecided", label: "Sin decidir" },
  { value: "Reinscribed", label: "Reinscritos" },
  { value: "NotReturning", label: "No regresan" },
];

/** Pestañas compactas de decisión para la barra de filtros (con conteo). */
export const REINSCRIPTION_DECISION_TABS: Array<{
  value: ReinscriptionDecisionFilter;
  label: string;
}> = [
  { value: "all", label: "Todos" },
  { value: "Undecided", label: "Sin decidir" },
  { value: "Reinscribed", label: "Reinscritos" },
  { value: "NotReturning", label: "No regresan" },
];

export const REINSCRIPTION_STATUS_META: Record<
  ReinscriptionStatus | "Undecided",
  { label: string; variant: "success" | "secondary" | "outline" }
> = {
  Reinscribed: { label: "Reinscrito", variant: "success" },
  NotReturning: { label: "No regresa", variant: "secondary" },
  Undecided: { label: "Sin decidir", variant: "outline" },
};

export const reinscriptionRuleSchema = z.object({
  allowPendingSubjects: z.boolean(),
  useSpecialEvaluation: z.boolean(),
  technicalFailureRepeats: z.boolean(),
  maxPendingSubjects: z
    .number({ error: "Indica un número entre 0 y 20." })
    .int("Indica un número entero.")
    .min(0, "El mínimo es 0 asignaturas.")
    .max(20, "El máximo es 20 asignaturas."),
});
export type ReinscriptionRuleFormValues = z.infer<typeof reinscriptionRuleSchema>;

export const DEFAULT_REINSCRIPTION_RULE: ReinscriptionRuleFormValues = {
  allowPendingSubjects: true,
  maxPendingSubjects: 3,
  useSpecialEvaluation: false,
  technicalFailureRepeats: false,
};

export function ruleToFormValues(
  rule: ReinscriptionRuleDto | undefined,
): ReinscriptionRuleFormValues {
  return rule
    ? {
        allowPendingSubjects: rule.allowPendingSubjects,
        maxPendingSubjects: rule.maxPendingSubjects,
        useSpecialEvaluation: rule.useSpecialEvaluation,
        technicalFailureRepeats: rule.technicalFailureRepeats,
      }
    : DEFAULT_REINSCRIPTION_RULE;
}

const PROBLEM_MESSAGES: Record<string, string> = {
  "Reinscription.SameYear": "El año que termina y el año que empieza deben ser distintos.",
  "Reinscription.InvalidYear": "Alguno de los años escolares seleccionados ya no existe.",
  "Reinscription.TargetBeforeSource": "El año que empieza debe ser posterior al año que termina.",
  "Reinscription.ResultRequired":
    "Elige un resultado definido para los estudiantes con notas incompletas antes de reinscribirlos.",
  "Reinscription.GradeRequired": "Selecciona el grado destino de cada estudiante a reinscribir.",
  "Reinscription.TargetClosed": "El año que empieza está cerrado y no admite reinscripciones.",
  "Reinscription.InvalidGrade": "Alguno de los grados destino seleccionados no es válido.",
  "Reinscription.InvalidDocuments": "Alguno de los documentos marcados ya no es válido.",
  "SubjectRecovery.CompletiveRequired":
    "Registra primero la nota de la completiva antes de la extraordinaria.",
  "SubjectRecovery.ExtraordinaryNotNeeded":
    "La completiva ya aprobó la materia: borra la nota de la extraordinaria.",
  "SubjectRecovery.InvalidScore": "Las notas deben estar entre 0 y 100.",
  "Recovery.SubjectNotFailed": "Esta materia no está reprobada y no necesita recuperación.",
  "Recovery.EnrollmentNotFound": "No se encontró la inscripción del estudiante en ese año.",
  "Recovery.YearOpen":
    "Cierra el año escolar antes de registrar recuperaciones: las notas finales aún pueden cambiar.",
  "PromotionRule.InvalidMaxPending": "El máximo de asignaturas pendientes debe estar entre 0 y 20.",
  "PendingSubject.NotFound": "No se encontró esa asignatura pendiente del estudiante.",
  "PendingSubject.YearClosed":
    "El año escolar de esta asignatura está cerrado y ya no admite exámenes.",
  "Course.NotFound": "No encontramos este curso o no tienes acceso a él.",
  "PromotionDecision.Forbidden":
    "Solo el tutor del curso o la administración pueden decidir la promoción.",
  "PromotionDecision.EnrollmentNotFound": "Ese estudiante no pertenece a este curso.",
  "PromotionDecision.GradesIncomplete":
    "Aún faltan notas o recuperaciones de este estudiante: no se puede decidir su promoción todavía.",
  "PromotionDecision.OptionDisabled":
    "Esa opción está desactivada en la regla de promoción del colegio.",
  "Recovery.NotRequired":
    "El estudiante ya repite por otra materia reprobada en la extraordinaria; esta recuperación no aplica.",
};

/** Traduce los códigos de error de reinscripción a un detalle en español. */
export function localizeReinscriptionProblem(problem: ProblemDetails): ProblemDetails {
  const message = PROBLEM_MESSAGES[problem.title];
  return message ? { ...problem, detail: message } : problem;
}

const dateKey = (value: string) => value.slice(0, 10);

/** Destino: el año abierto más reciente; origen: el año más reciente que empezó antes. */
export function pickDefaultYears(years: readonly AcademicYearDto[]): {
  sourceId: string;
  targetId: string;
} {
  const byStartDesc = [...years].sort((a, b) =>
    dateKey(b.startDate).localeCompare(dateKey(a.startDate)),
  );
  const target = byStartDesc.find((year) => !year.isClosed) ?? byStartDesc[0];
  if (!target) return { sourceId: "", targetId: "" };
  const source = byStartDesc.find(
    (year) => year.id !== target.id && dateKey(year.startDate) < dateKey(target.startDate),
  );
  return { sourceId: source?.id ?? "", targetId: target.id };
}

/** Con año de trabajo: origen = ese año y destino = el año que empieza después; si no hay, los de siempre. */
export function pickWorkingYears(
  years: readonly AcademicYearDto[],
  workingYearId: string | null | undefined,
): { sourceId: string; targetId: string } {
  const working = years.find((year) => year.id === workingYearId);
  if (working) {
    const next = [...years]
      .filter((year) => dateKey(year.startDate) > dateKey(working.startDate))
      .sort((a, b) => dateKey(a.startDate).localeCompare(dateKey(b.startDate)))[0];
    if (next) return { sourceId: working.id, targetId: next.id };
  }
  return pickDefaultYears(years);
}

/** Solo requisitos activos de reinscripción (aplican a todos o a estudiantes que regresan). */
export function selectReinscriptionRequirements(
  requirements: readonly DocumentRequirementDto[],
): DocumentRequirementDto[] {
  return requirements.filter(
    (item) =>
      item.isActive &&
      (item.appliesToAdmissionType === "All" || item.appliesToAdmissionType === "Returning"),
  );
}

/** Cambios locales de una fila aún no guardados. */
export interface ReinscriptionDraft {
  /** `null` borra el cambio manual y vuelve al resultado calculado. */
  finalResult?: DecidedResult | null;
  targetGradeLevelId?: string;
  receivedRequirementIds?: string[];
  notes?: string;
}
export type ReinscriptionDrafts = Record<string, ReinscriptionDraft>;

export interface ResolvedReinscriptionRow {
  override: DecidedResult | null;
  result: ReinscriptionResult;
  gradeLevelId: string;
  receivedRequirementIds: string[];
  notes: string;
}

function savedOverride(row: ReinscriptionRowDto): DecidedResult | null {
  const saved = row.finalResult;
  if (!saved || saved === "Incomplete" || saved === row.computedResult) return null;
  return saved;
}

function defaultGrade(row: ReinscriptionRowDto, result: ReinscriptionResult): string {
  return result === "Repeats" || result === "SpecialEvaluation"
    ? row.sourceGradeLevelId
    : (row.suggestedGradeLevelId ?? row.sourceGradeLevelId);
}

export function resolveReinscriptionRow(
  row: ReinscriptionRowDto,
  draft: ReinscriptionDraft | undefined,
): ResolvedReinscriptionRow {
  const override = draft?.finalResult !== undefined ? draft.finalResult : savedOverride(row);
  const result = override ?? row.computedResult;
  const gradeLevelId =
    draft?.targetGradeLevelId ??
    (draft?.finalResult !== undefined ? null : row.targetGradeLevelId) ??
    (result === "Incomplete" ? "" : defaultGrade(row, result));
  return {
    override,
    result,
    gradeLevelId,
    receivedRequirementIds: draft?.receivedRequirementIds ?? row.receivedRequirementIds,
    notes: draft?.notes ?? row.notes ?? "",
  };
}

export interface ReinscriptionBlocker {
  studentName: string;
  reason: string;
}

export interface ReinscriptionItemsBuild {
  items: ReinscriptionItemRequest[];
  blockers: ReinscriptionBlocker[];
}

/** Arma los ítems a enviar y detecta filas que aún no se pueden reinscribir. */
export function buildReinscriptionItems(
  rows: readonly ReinscriptionRowDto[],
  drafts: ReinscriptionDrafts,
  status: ReinscriptionStatus,
  validRequirementIds?: ReadonlySet<string>,
): ReinscriptionItemsBuild {
  const items: ReinscriptionItemRequest[] = [];
  const blockers: ReinscriptionBlocker[] = [];
  for (const row of rows) {
    const resolved = resolveReinscriptionRow(row, drafts[row.sourceEnrollmentId]);
    const notes = resolved.notes.trim();
    const item: ReinscriptionItemRequest = {
      sourceEnrollmentId: row.sourceEnrollmentId,
      status,
    };
    if (notes) item.notes = notes;
    if (status === "Reinscribed") {
      if (resolved.result === "Incomplete") {
        blockers.push({
          studentName: row.studentFullName,
          reason: "tiene notas incompletas: elige primero un resultado",
        });
        continue;
      }
      if (!resolved.gradeLevelId) {
        blockers.push({ studentName: row.studentFullName, reason: "falta el grado destino" });
        continue;
      }
      if (resolved.override) item.finalResult = resolved.override;
      item.targetGradeLevelId = resolved.gradeLevelId;
      const docs = [...new Set(resolved.receivedRequirementIds)].filter(
        (id) => !validRequirementIds || validRequirementIds.has(id),
      );
      item.receivedRequirementIds = docs;
    }
    items.push(item);
  }
  return { items, blockers };
}

export function describeBlockers(blockers: readonly ReinscriptionBlocker[]): string {
  const shown = blockers.slice(0, 3).map((item) => `${item.studentName} (${item.reason})`);
  const extra = blockers.length - shown.length;
  return `No se puede reinscribir: ${shown.join("; ")}${extra > 0 ? ` y ${extra} más` : ""}.`;
}

export function toSaveReinscriptionsRequest(
  sourceAcademicYearId: string,
  targetAcademicYearId: string,
  items: ReinscriptionItemRequest[],
): SaveReinscriptionsRequest {
  return { sourceAcademicYearId, targetAcademicYearId, items };
}

export interface ReinscriptionSummary {
  results: Record<ReinscriptionResult, number>;
  reinscribed: number;
  notReturning: number;
  undecided: number;
}

export function summarizeReinscriptions(
  rows: readonly ReinscriptionRowDto[],
): ReinscriptionSummary {
  const summary: ReinscriptionSummary = {
    results: {
      Promoted: 0,
      PromotedWithPending: 0,
      PendingRecovery: 0,
      Repeats: 0,
      Incomplete: 0,
      SpecialEvaluation: 0,
    },
    reinscribed: 0,
    notReturning: 0,
    undecided: 0,
  };
  for (const row of rows) {
    summary.results[row.computedResult] += 1;
    if (row.status === "Reinscribed") summary.reinscribed += 1;
    else if (row.status === "NotReturning") summary.notReturning += 1;
    else summary.undecided += 1;
  }
  return summary;
}

/** Conteos por decisión para la barra de filtros. */
export function countReinscriptionDecisions(
  summary: ReinscriptionSummary,
  total: number,
): Record<ReinscriptionDecisionFilter, number> {
  return {
    all: total,
    Undecided: summary.undecided,
    Reinscribed: summary.reinscribed,
    NotReturning: summary.notReturning,
  };
}

export interface ReinscriptionFilters {
  result: ReinscriptionResultFilter;
  decision: ReinscriptionDecisionFilter;
  sectionId: string;
  query: string;
}

const normalize = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es").trim();

export function filterReinscriptionRows(
  rows: readonly ReinscriptionRowDto[],
  filters: ReinscriptionFilters,
): ReinscriptionRowDto[] {
  const search = normalize(filters.query);
  return rows.filter((row) => {
    if (filters.result !== "all" && row.computedResult !== filters.result) return false;
    if (filters.decision !== "all" && (row.status ?? "Undecided") !== filters.decision)
      return false;
    if (filters.sectionId !== "all" && row.sourceSectionId !== filters.sectionId) return false;
    return (
      !search || [row.studentFullName, row.studentCode].some((v) => normalize(v).includes(search))
    );
  });
}

export function listReinscriptionSections(
  rows: readonly ReinscriptionRowDto[],
): Array<{ value: string; label: string }> {
  const seen = new Map<string, string>();
  for (const row of rows) seen.set(row.sourceSectionId, row.sourceSectionLabel);
  return [...seen].map(([value, label]) => ({ value, label }));
}

export function formatSubjectScore(subject: ReinscriptionSubjectDto): string {
  return subject.finalScore === null ? "Sin nota" : subject.finalScore.toFixed(1);
}

export function formatPublishedPeriods(subject: ReinscriptionSubjectDto): string | null {
  return subject.publishedPeriods < REINSCRIPTION_PERIODS_TOTAL
    ? `${subject.publishedPeriods} de ${REINSCRIPTION_PERIODS_TOTAL} períodos`
    : null;
}

/** Fórmulas MINERD mostradas como ayuda en el panel de recuperación. */
export function describeRecoveryFormulas(minPassingScore: number): string {
  return `Completiva: 50 % nota final + 50 % examen. Extraordinaria: 30 % nota final + 70 % examen. Se aprueba con ${minPassingScore}.`;
}

/** Materias que participan en la recuperación (reprobadas, con estado de recuperación). */
export function listRecoverySubjects(row: ReinscriptionRowDto): ReinscriptionSubjectDto[] {
  return row.subjects.filter((subject) => subject.recoveryStatus !== null);
}

export function hasRecovery(row: ReinscriptionRowDto): boolean {
  return listRecoverySubjects(row).length > 0;
}

export function canEnterCompletive(subject: ReinscriptionSubjectDto): boolean {
  return subject.recoveryStatus !== null && subject.recoveryStatus !== "NotRequired";
}

/** La extraordinaria solo aplica si la completiva no aprobó la materia. */
export function canEnterExtraordinary(subject: ReinscriptionSubjectDto): boolean {
  return (
    subject.recoveryStatus === "PendingExtraordinary" ||
    subject.recoveryStatus === "Failed" ||
    // Recuperada en la extraordinaria: se puede corregir esa nota.
    (subject.recoveryStatus === "Recovered" && subject.extraordinaryScore !== null)
  );
}

export interface RecoveryDraft {
  completive?: string;
  extraordinary?: string;
}
export type RecoveryDrafts = Record<string, RecoveryDraft>;

export const recoveryDraftKey = (enrollmentId: string, subjectId: string) =>
  `${enrollmentId}:${subjectId}`;

export function formatRecoveryInput(value: number | null): string {
  return value === null ? "" : String(value);
}

/** `null` = vacío; `undefined` = inválido; número entre 0 y 100 en otro caso. */
export function parseRecoveryScore(text: string): number | null | undefined {
  const value = text.trim().replace(",", ".");
  if (!value) return null;
  if (!/^\d+(\.\d+)?$/.test(value)) return undefined;
  const score = Number(value);
  return score >= 0 && score <= 100 ? score : undefined;
}

export function resolveRecoveryInputs(
  subject: ReinscriptionSubjectDto,
  draft: RecoveryDraft | undefined,
): { completive: string; extraordinary: string } {
  return {
    completive: draft?.completive ?? formatRecoveryInput(subject.completiveScore),
    extraordinary: draft?.extraordinary ?? formatRecoveryInput(subject.extraordinaryScore),
  };
}

export interface SaveSubjectRecoveryRequest {
  sourceAcademicYearId: string;
  sourceEnrollmentId: string;
  subjectId: string;
  completiveScore: number | null;
  extraordinaryScore: number | null;
}

export type RecoveryBuild =
  | { ok: true; request: SaveSubjectRecoveryRequest; changed: boolean }
  | { ok: false; message: string };

export function buildSubjectRecoveryRequest(
  sourceAcademicYearId: string,
  sourceEnrollmentId: string,
  subject: ReinscriptionSubjectDto,
  draft: RecoveryDraft | undefined,
): RecoveryBuild {
  const inputs = resolveRecoveryInputs(subject, draft);
  const completiveScore = parseRecoveryScore(inputs.completive);
  const extraordinaryScore = parseRecoveryScore(inputs.extraordinary);
  if (completiveScore === undefined || extraordinaryScore === undefined) {
    return { ok: false, message: "Las notas deben estar entre 0 y 100." };
  }
  return {
    ok: true,
    changed:
      completiveScore !== subject.completiveScore ||
      extraordinaryScore !== subject.extraordinaryScore,
    request: {
      sourceAcademicYearId,
      sourceEnrollmentId,
      subjectId: subject.subjectId,
      completiveScore,
      extraordinaryScore,
    },
  };
}

export const REINSCRIPTION_PAGE_SIZE = 10;

export function paginateReinscriptionRows<T>(
  items: readonly T[],
  page: number,
  pageSize = REINSCRIPTION_PAGE_SIZE,
) {
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page: current, pages, total: items.length };
}

/** Texto de la regla de promoción que se muestra al usuario. */
export function describePromotionRule(maxPendingSubjects: number): string {
  return `Pasa de grado debiendo hasta ${maxPendingSubjects} ${maxPendingSubjects === 1 ? "asignatura" : "asignaturas"}; con más, repite.`;
}

/** Resumen de las opciones activas de la regla; el encargado del curso decide el resultado final. */
export function describePromotionSettings(
  rule: Pick<
    ReinscriptionRuleDto,
    | "allowPendingSubjects"
    | "maxPendingSubjects"
    | "useSpecialEvaluation"
    | "technicalFailureRepeats"
  >,
): string[] {
  const lines = [
    rule.allowPendingSubjects
      ? describePromotionRule(rule.maxPendingSubjects)
      : "No se permite pasar de grado con asignaturas pendientes.",
  ];
  if (rule.useSpecialEvaluation)
    lines.push("Con 1 o 2 materias reprobadas se aplica la evaluación especial (MINERD).");
  if (rule.technicalFailureRepeats)
    lines.push("Reprobar una materia técnica hace repetir el grado.");
  return lines;
}

/**
 * Asignaturas que el estudiante arrastraría al siguiente grado: las de la decisión guardada
 * o, si aún no hay, las que siguen reprobadas tras la recuperación.
 */
export function listCarryOverSubjects(
  row: ReinscriptionRowDto,
  result: ReinscriptionResult,
): ReinscriptionSubjectDto[] {
  if (row.pendingSubjectIds.length > 0) {
    return row.subjects.filter((subject) => row.pendingSubjectIds.includes(subject.subjectId));
  }
  return result === "PromotedWithPending"
    ? row.subjects.filter((subject) => subject.recoveryStatus === "Failed")
    : [];
}

// ---- Asignaturas pendientes del año anterior (exámenes de saldo) ----

export type PendingExamFilter = "all" | "Pending" | "Failed";

export const PENDING_EXAM_STATUS_META: Record<
  PendingExamStatus,
  { label: string; variant: "success" | "warning" | "destructive" }
> = {
  Pending: { label: "Pendiente", variant: "warning" },
  Passed: { label: "Aprobada", variant: "success" },
  Failed: { label: "Reprobada — repite el grado", variant: "destructive" },
};

export const PENDING_EXAM_FILTER_OPTIONS: Array<{ value: PendingExamFilter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "Pending", label: "Pendientes" },
  { value: "Failed", label: "Reprobados" },
];

/** Conteos por estado del examen para la barra de filtros de asignaturas pendientes. */
export function summarizePendingExams(
  rows: readonly ReinscriptionRowDto[],
): Record<PendingExamFilter, number> {
  const debtors = rows.filter((row) => row.carriedSubjects.length > 0);
  const withStatus = (status: PendingExamStatus) =>
    debtors.filter((row) => row.carriedSubjects.some((subject) => subject.status === status))
      .length;
  return { all: debtors.length, Pending: withStatus("Pending"), Failed: withStatus("Failed") };
}

export function describePendingExamHelp(minPassingScore: number): string {
  return `El examen salda la asignatura que debe del año anterior. Se aprueba con ${minPassingScore}. Si lo reprueba, repite el grado que cursa.`;
}

export const hasCarriedSubjects = (row: ReinscriptionRowDto) => row.carriedSubjects.length > 0;

export function listPendingExamRows(rows: readonly ReinscriptionRowDto[]): ReinscriptionRowDto[] {
  return rows.filter(hasCarriedSubjects);
}

export function describeCarriedCount(count: number): string {
  return `Debe ${count}`;
}

export function filterPendingExamRows(
  rows: readonly ReinscriptionRowDto[],
  filters: { status: PendingExamFilter; query: string },
): ReinscriptionRowDto[] {
  const search = normalize(filters.query);
  return listPendingExamRows(rows).filter((row) => {
    if (
      filters.status !== "all" &&
      !row.carriedSubjects.some((subject) => subject.status === filters.status)
    ) {
      return false;
    }
    return (
      !search || [row.studentFullName, row.studentCode].some((v) => normalize(v).includes(search))
    );
  });
}

export const pendingExamDraftKey = (enrollmentId: string, subjectId: string) =>
  `${enrollmentId}:${subjectId}`;
export type PendingExamDrafts = Record<string, string>;

export function resolvePendingExamInput(
  subject: CarriedSubjectDto,
  draft: string | undefined,
): string {
  return draft ?? formatRecoveryInput(subject.examScore);
}

export interface SavePendingExamRequest {
  sourceEnrollmentId: string;
  subjectId: string;
  examScore: number | null;
}

export type PendingExamBuild =
  { ok: true; request: SavePendingExamRequest; changed: boolean } | { ok: false; message: string };

export function buildPendingExamRequest(
  subject: CarriedSubjectDto,
  draft: string | undefined,
): PendingExamBuild {
  const examScore = parseRecoveryScore(resolvePendingExamInput(subject, draft));
  if (examScore === undefined) return { ok: false, message: "La nota debe estar entre 0 y 100." };
  return {
    ok: true,
    changed: examScore !== subject.examScore,
    request: {
      sourceEnrollmentId: subject.sourceEnrollmentId,
      subjectId: subject.subjectId,
      examScore,
    },
  };
}
