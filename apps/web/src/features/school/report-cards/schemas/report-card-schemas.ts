import { z } from "zod";
import { normalizeSearch } from "../../courses/schemas/course-schemas";

export const REPORT_CARDS_HREF = "/report-cards";
export const REPORT_CARD_PERIODS = ["P1", "P2", "P3", "P4", "FINAL"] as const;
export type ReportCardPeriod = (typeof REPORT_CARD_PERIODS)[number];
export type ReportCardStatus = "NotStarted" | "Missing" | "Ready" | "AwaitingTutor" | "Outdated";
export const OBSERVATION_MAX_LENGTH = 400;

export interface ReportCardPeriodStatusDto {
  periodCode: ReportCardPeriod;
  status: ReportCardStatus;
  readyStudents: number;
  pendingSubjects: string[];
}

export interface ReportCardSectionDto {
  sectionId: string;
  sectionLabel: string;
  studentCount: number;
  tutorName: string | null;
  isTutor: boolean;
  periods: ReportCardPeriodStatusDto[];
}

export interface ReportCardSectionListDto {
  academicYearId: string | null;
  academicYearName: string | null;
  sections: ReportCardSectionDto[];
}

export interface ReportCardStudentDto {
  enrollmentId: string;
  studentCode: string;
  studentFullName: string;
  technicalTrackName: string | null;
  readyPeriods: ReportCardPeriod[];
  atRiskPeriods: ReportCardPeriod[];
}

export interface ReportCardSectionWorkspaceDto {
  sectionId: string;
  sectionLabel: string;
  academicYearId: string;
  academicYearName: string;
  yearClosed: boolean;
  tutorName: string | null;
  isTutor: boolean;
  canWriteObservations: boolean;
  minPassingScore: number | null;
  blockedReason: string | null;
  periods: ReportCardPeriodStatusDto[];
  students: ReportCardStudentDto[];
}

export interface ReportCardExamDto {
  finalShare: number;
  examScore: number;
  examShare: number;
  result: number;
}

export interface ReportCardRecoveryDto {
  status: string;
  completive: ReportCardExamDto | null;
  extraordinary: ReportCardExamDto | null;
}

export interface ReportCardRowDto {
  subjectName: string;
  p1: number | null;
  p2: number | null;
  p3: number | null;
  p4: number | null;
  final: number | null;
  isPassing: boolean;
  recovery: ReportCardRecoveryDto | null;
}

export interface ReportCardDocumentDto {
  enrollmentId: string;
  periodCode: ReportCardPeriod;
  institutionName: string;
  centerCode: string;
  address: string;
  academicYearName: string;
  sectionLabel: string;
  shiftLabel: string;
  studentFullName: string;
  studentCode: string;
  technicalTrackName: string | null;
  tutorName: string | null;
  minPassingScore: number;
  average: number | null;
  issuedAtUtc: string;
  versionNumber: number | null;
  isOutdated: boolean;
  subjects: ReportCardRowDto[];
  technicalSubjects: ReportCardRowDto[];
  observation: string | null;
  canWriteObservation: boolean;
}

export const observationSchema = z
  .string()
  .trim()
  .max(OBSERVATION_MAX_LENGTH, `Escribe como máximo ${OBSERVATION_MAX_LENGTH} caracteres.`);

export const reportCardHref = (sectionId: string) =>
  `${REPORT_CARDS_HREF}/${encodeURIComponent(sectionId)}`;

export const isReportCardPeriod = (value: unknown): value is ReportCardPeriod =>
  REPORT_CARD_PERIODS.includes(value as ReportCardPeriod);

export const periodLabel = (period: ReportCardPeriod) => (period === "FINAL" ? "Final" : period);

/** El nombre del año puede traer ya las palabras «Año escolar». */
export const schoolYearLabel = (name: string) =>
  /^año/i.test(name.trim()) ? name.trim() : `Año escolar ${name.trim()}`;

export const reportCardTitle = (period: ReportCardPeriod) =>
  period === "FINAL" ? "Boletín final" : `Boletín · Período ${period}`;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
export const studentsLabel = (count: number) => plural(count, "estudiante", "estudiantes");

export const boletinesLabel = (count: number) => plural(count, "boletín listo", "boletines listos");

/** Estado corto que se lee debajo de cada período. */
export function periodStatusLabel(item: ReportCardPeriodStatusDto, studentCount: number) {
  if (item.status === "NotStarted") return "Sin iniciar";
  if (item.status === "AwaitingTutor") return "Lo aprueba el tutor";
  if (item.status === "Outdated") return "Aprobar de nuevo";
  if (item.status === "Ready")
    return item.readyStudents < studentCount
      ? `${item.readyStudents} de ${studentCount} listos`
      : "Listo";
  const pending = item.pendingSubjects.length;
  if (item.periodCode === "FINAL" || pending === 0) return "Faltan notas";
  return pending === 1 ? "Falta 1 materia" : `Faltan ${pending} materias`;
}

export function periodTone(status: ReportCardStatus): "ready" | "pending" | "idle" {
  if (status === "Ready") return "ready";
  return status === "NotStarted" ? "idle" : "pending";
}

/** Abre en el período pedido o en el más reciente que ya se puede entregar. */
export function initialPeriod(
  periods: readonly ReportCardPeriodStatusDto[],
  requested?: string | null,
): ReportCardPeriod {
  if (isReportCardPeriod(requested)) return requested;
  return periods.findLast((item) => item.readyStudents > 0)?.periodCode ?? "P1";
}

export const isStudentReady = (student: ReportCardStudentDto, period: ReportCardPeriod) =>
  student.readyPeriods.includes(period);

/** La final se juzga con el promedio de los cuatro períodos: el mismo acumulado que en P4. */
export const isStudentAtRisk = (student: ReportCardStudentDto, period: ReportCardPeriod) =>
  isStudentReady(student, period) &&
  student.atRiskPeriods.includes(period === "FINAL" ? "P4" : period);

/** En la final ya no hay riesgo: alguna nota quedó bajo el mínimo, aunque luego se recupere. */
export const riskLabel = (period: ReportCardPeriod) =>
  period === "FINAL" ? "Bajo el mínimo" : "En riesgo";

export const defaultStudentId = (
  students: readonly ReportCardStudentDto[],
  period: ReportCardPeriod,
) =>
  (students.find((student) => isStudentReady(student, period)) ?? students[0])?.enrollmentId ??
  null;

export function filterReportCardStudents(students: readonly ReportCardStudentDto[], query: string) {
  const search = normalizeSearch(query);
  return students.filter((student) =>
    normalizeSearch(
      `${student.studentFullName} ${student.studentCode} ${student.technicalTrackName ?? ""}`,
    ).includes(search),
  );
}

export function filterReportCardSections(sections: readonly ReportCardSectionDto[], query: string) {
  const search = normalizeSearch(query);
  return sections.filter((section) =>
    normalizeSearch(`${section.sectionLabel} ${section.tutorName ?? ""}`).includes(search),
  );
}

export function pendingSubjectsText(subjects: readonly string[], limit = 4) {
  if (subjects.length === 0) return "";
  if (subjects.length === 1) return subjects[0];
  if (subjects.length > limit)
    return `${subjects.slice(0, limit).join(", ")} y ${subjects.length - limit} más`;
  return `${subjects.slice(0, -1).join(", ")} y ${subjects[subjects.length - 1]}`;
}

/** Explica por qué todavía no hay boletín, en palabras de quien lo espera. */
export function notReadyMessage(item: ReportCardPeriodStatusDto, isTutor: boolean) {
  if (item.periodCode === "FINAL") {
    if (item.status === "AwaitingTutor" || item.status === "Outdated")
      return isTutor
        ? "Los cuatro períodos están publicados. Revisa y aprueba la final para entregarla."
        : "Los cuatro períodos están publicados. Falta que el tutor apruebe la final.";
    return "El boletín final se arma cuando los cuatro períodos estén publicados y el tutor lo apruebe.";
  }
  if (item.status === "NotStarted")
    return `Ninguna materia ha publicado ${item.periodCode} todavía.`;
  const pending = pendingSubjectsText(item.pendingSubjects);
  return pending
    ? `En ${item.periodCode} falta que publiquen: ${pending}.`
    : `A este estudiante le faltan notas publicadas en ${item.periodCode}.`;
}

export const formatScore = (value: number | null) =>
  value === null ? "—" : String(Math.round(value * 100) / 100);
