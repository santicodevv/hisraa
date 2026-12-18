import { z } from "zod";
import type { BiologicalSex } from "@/lib/api/types";

export type AdmissionStatus = "Pending" | "Accepted" | "Rejected";
export type AdmissionStatusFilter = AdmissionStatus | "all";
export type DocumentAdmissionType = "All" | "NewAdmission" | "Returning" | "Transfer";

export interface AdmissionApplicationDto {
  id: string;
  status: AdmissionStatus;
  academicYearId: string;
  academicYearCode: string;
  requestedGradeLevelId: string;
  requestedGradeLevelName: string;
  firstName: string;
  lastName: string;
  fullName: string;
  birthDate: string;
  sex: BiologicalSex;
  nationality?: string | null;
  birthPlace?: string | null;
  nationalIdNumber?: string | null;
  province?: string | null;
  municipality?: string | null;
  sector?: string | null;
  streetAddress?: string | null;
  previousSchoolName?: string | null;
  previousSchoolCode?: string | null;
  guardianFullName: string;
  guardianRelationship: string;
  guardianPhoneNumber?: string | null;
  guardianEmail?: string | null;
  guardianNationalIdNumber?: string | null;
  notes?: string | null;
  receivedRequirementIds: string[];
  decisionReason?: string | null;
  decidedAtUtc?: string | null;
  studentId?: string | null;
  studentCode?: string | null;
  createdAtUtc: string;
}

export interface DocumentRequirementDto {
  id: string;
  documentTypeCode: string;
  displayName: string;
  description?: string | null;
  scope: string;
  appliesToStage?: string | null;
  appliesToAdmissionType: DocumentAdmissionType;
  isMandatory: boolean;
  isActive: boolean;
}

export const ADMISSION_STATUS_FILTER_OPTIONS: Array<{
  value: AdmissionStatusFilter;
  label: string;
}> = [
  { value: "Pending", label: "En revisión" },
  { value: "Accepted", label: "Aceptadas" },
  { value: "Rejected", label: "Rechazadas" },
  { value: "all", label: "Todas" },
];

export const ADMISSION_STATUS_META: Record<
  AdmissionStatus,
  { label: string; variant: "secondary" | "success" | "destructive" }
> = {
  Pending: { label: "En revisión", variant: "secondary" },
  Accepted: { label: "Aceptada", variant: "success" },
  Rejected: { label: "Rechazada", variant: "destructive" },
};

export const GUARDIAN_RELATIONSHIP_SUGGESTIONS = ["Madre", "Padre", "Tutor legal", "Abuelo/a"];

const optionalText = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres.`).optional();

const requiredName = (label: string) =>
  z.string().trim().min(2, `${label} son obligatorios.`).max(120, "Máximo 120 caracteres.");

export const admissionSchema = z
  .object({
    academicYearId: z.string().min(1, "Selecciona el año escolar."),
    requestedGradeLevelId: z.string().min(1, "Selecciona el grado solicitado."),
    firstName: requiredName("Los nombres del estudiante"),
    lastName: requiredName("Los apellidos del estudiante"),
    birthDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Indica una fecha de nacimiento válida (AAAA-MM-DD).")
      .refine((value) => {
        const date = new Date(value + "T00:00:00Z");
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
      }, "Indica una fecha de nacimiento válida.")
      .refine(
        (value) => value >= "1995-01-01" && value <= new Date().toISOString().slice(0, 10),
        "La fecha debe estar entre 1995 y hoy.",
      ),
    sex: z.enum(["Unspecified", "Female", "Male"]),
    nationality: optionalText(64),
    birthPlace: optionalText(160),
    nationalIdNumber: optionalText(32),
    province: optionalText(64),
    municipality: optionalText(64),
    sector: optionalText(80),
    streetAddress: optionalText(200),
    previousSchoolName: optionalText(160),
    previousSchoolCode: optionalText(32),
    guardianFullName: z
      .string()
      .trim()
      .min(1, "El nombre del tutor es obligatorio.")
      .max(160, "Máximo 160 caracteres."),
    guardianRelationship: z
      .string()
      .trim()
      .min(1, "El parentesco del tutor es obligatorio.")
      .max(40, "Máximo 40 caracteres."),
    guardianPhoneNumber: optionalText(32),
    guardianEmail: z
      .string()
      .trim()
      .max(254, "Máximo 254 caracteres.")
      .refine(
        (value) => value === "" || z.string().email().safeParse(value).success,
        "El correo del tutor no tiene un formato válido.",
      )
      .optional(),
    guardianNationalIdNumber: optionalText(32),
    notes: optionalText(1000),
    receivedRequirementIds: z.array(z.string()).max(50, "Demasiados documentos marcados."),
  })
  .superRefine((value, ctx) => {
    if (!value.guardianPhoneNumber?.trim() && !value.guardianEmail?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["guardianPhoneNumber"],
        message: "Indica al menos un teléfono o correo del tutor.",
      });
    }
  });

export type AdmissionFormValues = z.infer<typeof admissionSchema>;

export const acceptAdmissionSchema = z.object({
  studentCode: z
    .string()
    .trim()
    .min(3, "El código de expediente es obligatorio (ej. EST-2026-001).")
    .max(32, "Máximo 32 caracteres."),
});
export type AcceptAdmissionFormValues = z.infer<typeof acceptAdmissionSchema>;

export const rejectAdmissionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Explica el motivo (mínimo 5 caracteres).")
    .max(500, "Máximo 500 caracteres."),
});
export type RejectAdmissionFormValues = z.infer<typeof rejectAdmissionSchema>;

export interface UpsertAdmissionRequest {
  academicYearId: string;
  requestedGradeLevelId: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  guardianFullName: string;
  guardianRelationship: string;
  sex: BiologicalSex;
  nationality: string | null;
  birthPlace: string | null;
  nationalIdNumber: string | null;
  province: string | null;
  municipality: string | null;
  sector: string | null;
  streetAddress: string | null;
  previousSchoolName: string | null;
  previousSchoolCode: string | null;
  guardianPhoneNumber: string | null;
  guardianEmail: string | null;
  guardianNationalIdNumber: string | null;
  notes: string | null;
  receivedRequirementIds: string[];
}

const blankToNull = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export function toUpsertAdmissionRequest(values: AdmissionFormValues): UpsertAdmissionRequest {
  return {
    academicYearId: values.academicYearId,
    requestedGradeLevelId: values.requestedGradeLevelId,
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    birthDate: values.birthDate,
    guardianFullName: values.guardianFullName.trim(),
    guardianRelationship: values.guardianRelationship.trim(),
    sex: values.sex,
    nationality: blankToNull(values.nationality),
    birthPlace: blankToNull(values.birthPlace),
    nationalIdNumber: blankToNull(values.nationalIdNumber),
    province: blankToNull(values.province),
    municipality: blankToNull(values.municipality),
    sector: blankToNull(values.sector),
    streetAddress: blankToNull(values.streetAddress),
    previousSchoolName: blankToNull(values.previousSchoolName),
    previousSchoolCode: blankToNull(values.previousSchoolCode),
    guardianPhoneNumber: blankToNull(values.guardianPhoneNumber),
    guardianEmail: blankToNull(values.guardianEmail),
    guardianNationalIdNumber: blankToNull(values.guardianNationalIdNumber),
    notes: blankToNull(values.notes),
    receivedRequirementIds: [...new Set(values.receivedRequirementIds)],
  };
}

export function emptyAdmissionValues(academicYearId = ""): AdmissionFormValues {
  return {
    academicYearId,
    requestedGradeLevelId: "",
    firstName: "",
    lastName: "",
    birthDate: "",
    sex: "Unspecified",
    nationality: "Dominicana",
    birthPlace: "",
    nationalIdNumber: "",
    province: "",
    municipality: "",
    sector: "",
    streetAddress: "",
    previousSchoolName: "",
    previousSchoolCode: "",
    guardianFullName: "",
    guardianRelationship: "",
    guardianPhoneNumber: "",
    guardianEmail: "",
    guardianNationalIdNumber: "",
    notes: "",
    receivedRequirementIds: [],
  };
}

export function admissionToFormValues(dto: AdmissionApplicationDto): AdmissionFormValues {
  return {
    academicYearId: dto.academicYearId,
    requestedGradeLevelId: dto.requestedGradeLevelId,
    firstName: dto.firstName,
    lastName: dto.lastName,
    birthDate: dto.birthDate.slice(0, 10),
    sex: dto.sex ?? "Unspecified",
    nationality: dto.nationality ?? "",
    birthPlace: dto.birthPlace ?? "",
    nationalIdNumber: dto.nationalIdNumber ?? "",
    province: dto.province ?? "",
    municipality: dto.municipality ?? "",
    sector: dto.sector ?? "",
    streetAddress: dto.streetAddress ?? "",
    previousSchoolName: dto.previousSchoolName ?? "",
    previousSchoolCode: dto.previousSchoolCode ?? "",
    guardianFullName: dto.guardianFullName,
    guardianRelationship: dto.guardianRelationship,
    guardianPhoneNumber: dto.guardianPhoneNumber ?? "",
    guardianEmail: dto.guardianEmail ?? "",
    guardianNationalIdNumber: dto.guardianNationalIdNumber ?? "",
    notes: dto.notes ?? "",
    receivedRequirementIds: [...dto.receivedRequirementIds],
  };
}

/** Solo requisitos activos que aplican a estudiantes nuevos. */
export function selectAdmissionRequirements(
  requirements: readonly DocumentRequirementDto[],
): DocumentRequirementDto[] {
  return requirements.filter(
    (item) =>
      item.isActive &&
      (item.appliesToAdmissionType === "All" || item.appliesToAdmissionType === "NewAdmission"),
  );
}

export interface AdmissionDocumentProgress {
  received: number;
  total: number;
  missingMandatory: string[];
}

export function getAdmissionDocumentProgress(
  receivedIds: readonly string[],
  requirements: readonly DocumentRequirementDto[],
): AdmissionDocumentProgress {
  const received = new Set(receivedIds);
  return {
    received: requirements.filter((item) => received.has(item.id)).length,
    total: requirements.length,
    missingMandatory: requirements
      .filter((item) => item.isMandatory && !received.has(item.id))
      .map((item) => item.displayName),
  };
}

const normalize = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es").trim();

export function filterAdmissions(
  admissions: readonly AdmissionApplicationDto[],
  query: string,
  status: AdmissionStatusFilter,
): AdmissionApplicationDto[] {
  const search = normalize(query);
  return admissions.filter((item) => {
    if (status !== "all" && item.status !== status) return false;
    return (
      !search ||
      [item.fullName, item.guardianFullName, item.studentCode ?? ""].some((value) =>
        normalize(value).includes(search),
      )
    );
  });
}

export interface AdmissionCounts {
  Pending: number;
  Accepted: number;
  Rejected: number;
  all: number;
}

export function summarizeAdmissions(
  admissions: readonly AdmissionApplicationDto[],
): AdmissionCounts {
  let Pending = 0;
  let Accepted = 0;
  let Rejected = 0;
  for (const item of admissions) {
    if (item.status === "Pending") Pending += 1;
    else if (item.status === "Accepted") Accepted += 1;
    else if (item.status === "Rejected") Rejected += 1;
  }
  return { Pending, Accepted, Rejected, all: admissions.length };
}
