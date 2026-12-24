import type { EnrollmentStatus, GradeModality, ProblemDetails } from "@/lib/api/types";
import type { SelectOption } from "@/components/ui/select-types";
import { shortGradeName } from "./technical-track-view";

/** Técnica activa con su cupo en un año y grado (GET /availability). */
export interface TechnicalAvailabilityDto {
  id: string;
  code: string;
  name: string;
  capacity: number | null;
  enrolledCount: number;
  /** `null` cuando la técnica no tiene límite de cupo. */
  remainingSeats: number | null;
  hasPlan: boolean;
}

export interface AssignTechnicalTrackRequest {
  technicalTrackId: string | null;
}

export interface TechnicalEnrollmentResultDto {
  enrollmentId: string;
  technicalTrackId: string | null;
  technicalTrackName: string | null;
}

/** Campos técnicos que acompañan a una matrícula en los DTOs del backend. */
export interface TechnicalEnrollmentFields {
  technicalTrackId?: string | null;
  technicalTrackName?: string | null;
  requiresTechnicalTrack?: boolean;
  status: EnrollmentStatus | string;
}

/** Valor del select cuando no se elige técnica (los selects no admiten `null`). */
export const NO_TECHNICAL_TRACK = "";

/** Matrículas que ya no ocupan lugar y por eso no necesitan técnica. */
const NO_TRACK_NEEDED_STATUSES: readonly string[] = ["Withdrawn", "Transferred"];

/** «Sin técnica registrada»: grado técnico, sin técnica y con la matrícula todavía vigente. */
export function lacksTechnicalTrack(enrollment: TechnicalEnrollmentFields | null | undefined) {
  return (
    !!enrollment &&
    enrollment.requiresTechnicalTrack === true &&
    !enrollment.technicalTrackId &&
    !NO_TRACK_NEEDED_STATUSES.includes(enrollment.status)
  );
}

export function seatsLabel(track: Pick<TechnicalAvailabilityDto, "remainingSeats">): string {
  if (track.remainingSeats === null) return "sin límite";
  if (track.remainingSeats === 0) return "sin cupo";
  return track.remainingSeats === 1 ? "queda 1" : `quedan ${track.remainingSeats}`;
}

/**
 * Opciones del select de técnica con su cupo. La técnica que el estudiante ya tiene sigue
 * disponible aunque esté llena —su lugar ya cuenta en la ocupación— y se marca como «actual».
 */
export function technicalTrackOptions(
  availability: readonly TechnicalAvailabilityDto[],
  currentTrackId: string | null = null,
): SelectOption[] {
  return availability.map((track) => ({
    value: track.id,
    label: `${track.name} — ${track.id === currentTrackId ? "actual" : seatsLabel(track)}`,
    disabled: track.remainingSeats === 0 && track.id !== currentTrackId,
  }));
}

/**
 * Si el grado de la sección es Técnico-Profesional. Cuando el backend informa la modalidad se
 * usa; si no, se deduce de que alguna técnica tenga plan en ese grado (solo los grados
 * técnicos pueden tener plan).
 */
export function isTechnicalGrade(
  modality: GradeModality | undefined,
  availability: readonly TechnicalAvailabilityDto[],
): boolean {
  return modality !== undefined
    ? modality === "TechnicalProfessional"
    : availability.some((track) => track.hasPlan);
}

/** Valor del select → cuerpo de la petición: vacío significa «sin técnica». */
export function toTrackId(value: string): string | null {
  return value === NO_TECHNICAL_TRACK ? null : value;
}

/** Errores de técnica que también pueden llegar al matricular o al colocar. */
const PROBLEM_MESSAGES: Record<string, string> = {
  "TechnicalEnrollment.CapacityExceeded":
    "La técnica no tiene cupo disponible. Elige otra o aumenta su cupo.",
  "TechnicalEnrollment.GradeNotTechnical":
    "Este grado no es Técnico-Profesional, por lo que no lleva técnica.",
  "TechnicalEnrollment.TrackInactive": "La técnica elegida está inactiva.",
  "TechnicalEnrollment.EnrollmentInactive":
    "La matrícula está retirada o trasladada y ya no admite cambios de técnica.",
};

/** Errores propios de cambiar la técnica de una matrícula existente. */
const ASSIGNMENT_MESSAGES: Record<string, string> = {
  "AcademicYear.Closed": "El año escolar está cerrado y no admite cambios de técnica.",
  "Enrollment.SameTechnicalTrack": "El estudiante ya está en esa técnica.",
  "Entitlement.ReadOnly":
    "El módulo de técnicas está en solo lectura: no se pueden registrar técnicas.",
};

/** Traduce los errores de cupo y grado; sirve también para la matrícula y la colocación. */
export function localizeTechnicalEnrollmentProblem(problem: ProblemDetails): ProblemDetails {
  const message = PROBLEM_MESSAGES[problem.title];
  return message ? { ...problem, detail: message } : problem;
}

/** Igual que la anterior, más los errores de cambiar la técnica de una matrícula existente. */
export function localizeTechnicalAssignmentProblem(problem: ProblemDetails): ProblemDetails {
  const message = ASSIGNMENT_MESSAGES[problem.title];
  return message ? { ...problem, detail: message } : localizeTechnicalEnrollmentProblem(problem);
}

/** Aviso de la colocación: la técnica heredada no tiene plan en el grado nuevo. */
export function placementTechnicalWarning(candidate: {
  technicalTrackName?: string | null;
  technicalTrackWithoutPlan?: boolean;
  gradeLevelName: string;
}): string | null {
  if (!candidate.technicalTrackName || !candidate.technicalTrackWithoutPlan) return null;
  return `${candidate.technicalTrackName} no tiene plan en ${shortGradeName(candidate.gradeLevelName)}`;
}
