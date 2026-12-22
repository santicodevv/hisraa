import { z } from "zod";
import type { ProblemDetails } from "@/lib/api/types";

export const TECHNICAL_TRACK_PAGE_SIZE = 10;
export const TECHNICAL_TRACK_CODE_MAX = 20;
export const TECHNICAL_TRACK_NAME_MAX = 120;
export const TECHNICAL_TRACK_CAPACITY_MAX = 1000;

export interface TechnicalPlanDto {
  gradeLevelId: string;
  gradeLevelName: string;
  subjectIds: string[];
  /** Estudiantes inscritos en esa técnica y grado en el año consultado (solo con `academicYearId`). */
  enrolledCount?: number;
}

export interface TechnicalTrackDto {
  id: string;
  code: string;
  name: string;
  capacity: number | null;
  isActive: boolean;
  plans: TechnicalPlanDto[];
}

export interface TechnicalTrackPageDto {
  totalCount: number;
  page: number;
  pageSize: number;
  items: TechnicalTrackDto[];
}

export interface TechnicalOptionsDto {
  grades: { id: string; displayName: string }[];
  subjects: { id: string; code: string; name: string }[];
}

export interface TechnicalTrackRequest {
  code: string;
  name: string;
  capacity: number | null;
  isActive: boolean;
}

/** Cupo escrito como texto: vacío significa «sin límite». */
export function parseCapacity(text: string): number | null | "invalid" {
  const value = text.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value)) return "invalid";
  const number = Number(value);
  return number >= 1 && number <= TECHNICAL_TRACK_CAPACITY_MAX ? number : "invalid";
}

export const technicalTrackFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Indica el código de la técnica.")
    .max(TECHNICAL_TRACK_CODE_MAX, `Máximo ${TECHNICAL_TRACK_CODE_MAX} caracteres.`),
  name: z
    .string()
    .trim()
    .min(1, "Indica el nombre de la técnica.")
    .max(TECHNICAL_TRACK_NAME_MAX, `Máximo ${TECHNICAL_TRACK_NAME_MAX} caracteres.`),
  capacity: z
    .string()
    .trim()
    .refine((value) => parseCapacity(value) !== "invalid", {
      message: `El cupo debe ser un número entre 1 y ${TECHNICAL_TRACK_CAPACITY_MAX}, o quedar vacío.`,
    }),
  isActive: z.boolean(),
});
export type TechnicalTrackFormValues = z.infer<typeof technicalTrackFormSchema>;

export const technicalPlanRequestSchema = z.object({
  subjectIds: z.array(z.string().min(1)),
});

export const EMPTY_TECHNICAL_TRACK_FORM: TechnicalTrackFormValues = {
  code: "",
  name: "",
  capacity: "",
  isActive: true,
};

export function trackToFormValues(track: TechnicalTrackDto): TechnicalTrackFormValues {
  return {
    code: track.code,
    name: track.name,
    capacity: track.capacity === null ? "" : String(track.capacity),
    isActive: track.isActive,
  };
}

export function toTrackRequest(values: TechnicalTrackFormValues): TechnicalTrackRequest {
  const capacity = parseCapacity(values.capacity);
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    capacity: capacity === "invalid" ? null : capacity,
    isActive: values.isActive,
  };
}

const PROBLEM_MESSAGES: Record<string, string> = {
  "TechnicalTrack.DuplicateCode": "Ya existe una técnica con ese código.",
  "TechnicalTrack.InvalidData": "Revisa el código y el nombre de la técnica.",
  "TechnicalTrack.InvalidCapacity": "El cupo debe estar entre 1 y 1000, o quedar vacío.",
  "TechnicalTrack.NotFound": "No encontramos esta técnica.",
  "TechnicalPlan.InvalidSubjects": "Alguna de las materias elegidas no es una materia técnica.",
  "TechnicalPlan.GradeNotTechnical": "Este grado no tiene la modalidad Técnico-Profesional.",
};

export function localizeTechnicalProblem(problem: ProblemDetails): ProblemDetails {
  const message = PROBLEM_MESSAGES[problem.title];
  return message ? { ...problem, detail: message } : problem;
}
