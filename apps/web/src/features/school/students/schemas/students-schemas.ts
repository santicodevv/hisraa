import { z } from "zod";
import type {
  BiologicalSex,
  DocumentSubmissionStatus,
  EnrollmentAdmissionType,
  EnrollStudentRequest,
  EnrollmentStatus,
  ScholarshipStatus,
} from "@/lib/api/types";

export const BIOLOGICAL_SEX_OPTIONS: Array<{ value: BiologicalSex; label: string }> = [
  { value: "Unspecified", label: "No especificado" },
  { value: "Female", label: "Femenino" },
  { value: "Male", label: "Masculino" },
];

export const BLOOD_TYPE_OPTIONS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] as const;

export const ENROLLMENT_ADMISSION_TYPE_OPTIONS: Array<{
  value: EnrollmentAdmissionType;
  label: string;
}> = [
  { value: "NewAdmission", label: "Nuevo ingreso" },
  { value: "Returning", label: "Reingreso" },
  { value: "Transfer", label: "Transferido" },
];

export const SCHOLARSHIP_STATUS_OPTIONS: Array<{
  value: ScholarshipStatus;
  label: string;
}> = [
  { value: "None", label: "Ninguna" },
  { value: "Partial", label: "Parcial" },
  { value: "Full", label: "Completa" },
];

export const INITIAL_ENROLLMENT_STATUS_OPTIONS: Array<{
  value: "Active" | "PreEnrolled" | "Admitted";
  label: string;
}> = [
  { value: "Active", label: "Activo" },
  { value: "PreEnrolled", label: "Preinscrito" },
  { value: "Admitted", label: "Admitido" },
];

export const ENROLLMENT_STATUS_OPTIONS: Array<{
  value: EnrollmentStatus;
  label: string;
}> = [
  { value: "PreEnrolled", label: "Preinscrito" },
  { value: "Admitted", label: "Admitido" },
  { value: "Active", label: "Activo" },
  { value: "Promoted", label: "Promovido" },
  { value: "Repeated", label: "Repitente" },
  { value: "Transferred", label: "Transferido" },
  { value: "Withdrawn", label: "Retirado" },
];

export function getBiologicalSexLabel(sex?: BiologicalSex | null): string {
  return BIOLOGICAL_SEX_OPTIONS.find((item) => item.value === sex)?.label ?? "No especificado";
}

export function getAdmissionTypeLabel(type?: EnrollmentAdmissionType | null): string {
  return (
    ENROLLMENT_ADMISSION_TYPE_OPTIONS.find((item) => item.value === type)?.label ?? "Nuevo ingreso"
  );
}

export function getScholarshipStatusLabel(status?: ScholarshipStatus | null): string {
  return SCHOLARSHIP_STATUS_OPTIONS.find((item) => item.value === status)?.label ?? "Ninguna";
}

export function getStudentDocumentStatusMeta(status: DocumentSubmissionStatus) {
  switch (status) {
    case "Pending":
      return { label: "Pendiente", variant: "secondary" as const };
    case "Uploaded":
      return { label: "Subido", variant: "warning" as const };
    case "Verified":
      return { label: "Verificado", variant: "success" as const };
    case "Rejected":
      return { label: "Rechazado", variant: "destructive" as const };
    case "Waived":
      return { label: "Exonerado", variant: "secondary" as const };
  }
}

export const STUDENT_DOCUMENT_ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const STUDENT_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export function validateStudentDocumentFile(file: Pick<File, "size" | "type">): string | null {
  if (!STUDENT_DOCUMENT_ALLOWED_TYPES.includes(file.type.toLowerCase())) {
    return "Usa un archivo PDF, JPG o PNG.";
  }
  if (file.size <= 0 || file.size > STUDENT_DOCUMENT_MAX_BYTES) {
    return "El archivo no puede estar vacío ni superar 10 MB.";
  }
  return null;
}

export const GUARDIAN_RELATIONSHIP_SUGGESTIONS = [
  "Madre",
  "Padre",
  "Tutor Legal",
  "Abuela / Abuelo",
  "Tía / Tío",
  "Hermana / Hermano Mayor",
] as const;

export function calculateStudentAge(
  birthDateIso: string,
  referenceDate: Date = new Date(),
): number {
  const parts = birthDateIso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return 0;
  }

  const [birthYear, birthMonth, birthDay] = parts;
  let age = referenceDate.getUTCFullYear() - birthYear;
  const currentMonth = referenceDate.getUTCMonth() + 1;
  const currentDay = referenceDate.getUTCDate();

  if (currentMonth < birthMonth || (currentMonth === birthMonth && currentDay < birthDay)) {
    age -= 1;
  }

  return Math.max(0, age);
}

export function calculateSectionOccupancyPercent(
  activeEnrollments: number,
  capacity: number,
): number {
  if (capacity <= 0 || activeEnrollments <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((activeEnrollments / capacity) * 100));
}

export function getEnrollmentStatusMeta(status: EnrollmentStatus) {
  switch (status) {
    case "PreEnrolled":
      return {
        label: "Preinscrito",
        shortLabel: "Preinscrito",
        badgeClass: "border-slate-200 bg-slate-50 text-slate-700",
        dotClass: "bg-slate-400",
      };
    case "Admitted":
      return {
        label: "Admitido",
        shortLabel: "Admitido",
        badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
        dotClass: "bg-indigo-500",
      };
    case "Active":
      return {
        label: "Matriculado Activo",
        shortLabel: "Activo",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
        dotClass: "bg-emerald-500",
      };
    case "Withdrawn":
      return {
        label: "Matrícula Retirada",
        shortLabel: "Retirado",
        badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
        dotClass: "bg-rose-500",
      };
    case "Transferred":
      return {
        label: "Trasladado",
        shortLabel: "Trasladado",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
        dotClass: "bg-amber-500",
      };
    case "Promoted":
      return {
        label: "Promovido",
        shortLabel: "Promovido",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
        dotClass: "bg-sky-500",
      };
    case "Repeated":
      return {
        label: "Repitente",
        shortLabel: "Repitente",
        badgeClass: "border-orange-200 bg-orange-50 text-orange-800",
        dotClass: "bg-orange-500",
      };
  }
}

const studentProfileBaseFields = {
  firstName: z
    .string()
    .trim()
    .min(2, "Los nombres del estudiante son obligatorios.")
    .max(100, "Máximo 100 caracteres."),
  lastName: z
    .string()
    .trim()
    .min(2, "Los apellidos del estudiante son obligatorios.")
    .max(100, "Máximo 100 caracteres."),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Indique una fecha de nacimiento válida (AAAA-MM-DD).")
    .refine((value) => {
      const date = new Date(value + "T00:00:00Z");
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }, "Indique una fecha de nacimiento válida.")
    .refine(
      (value) => value >= "1995-01-01" && value <= new Date().toISOString().slice(0, 10),
      "La fecha debe estar entre 1995 y hoy.",
    ),
  sigerdExternalId: z.string().trim().max(64, "Máximo 64 caracteres.").optional(),
  sex: z.enum(["Unspecified", "Female", "Male"]).optional(),
  nationality: z.string().trim().max(80, "Máximo 80 caracteres.").optional(),
  birthPlace: z.string().trim().max(120, "Máximo 120 caracteres.").optional(),
  nationalIdNumber: z.string().trim().max(32, "Máximo 32 caracteres.").optional(),
  birthCertificateReference: z.string().trim().max(120, "Máximo 120 caracteres.").optional(),
  province: z.string().trim().max(80, "Máximo 80 caracteres.").optional(),
  municipality: z.string().trim().max(80, "Máximo 80 caracteres.").optional(),
  sector: z.string().trim().max(120, "Máximo 120 caracteres.").optional(),
  streetAddress: z.string().trim().max(240, "Máximo 240 caracteres.").optional(),
};

export const createStudentSchema = z.object({
  studentCode: z
    .string()
    .trim()
    .min(3, "El código de expediente es obligatorio (ej. EST-2026-001).")
    .max(32, "Máximo 32 caracteres."),
  ...studentProfileBaseFields,
});

export type CreateStudentFormValues = z.infer<typeof createStudentSchema>;

export const updateStudentSchema = z.object(studentProfileBaseFields);

export type UpdateStudentFormValues = z.infer<typeof updateStudentSchema>;

export const studentHealthProfileSchema = z.object({
  bloodType: z.string().trim().max(8, "Máximo 8 caracteres.").optional(),
  insuranceProvider: z.string().trim().max(120, "Máximo 120 caracteres.").optional(),
  insurancePolicyNumber: z.string().trim().max(64, "Máximo 64 caracteres.").optional(),
  allergies: z.string().trim().max(500, "Máximo 500 caracteres.").optional(),
  medicalConditions: z.string().trim().max(500, "Máximo 500 caracteres.").optional(),
  specialEducationalNeeds: z.string().trim().max(500, "Máximo 500 caracteres.").optional(),
  emergencyContactName: z.string().trim().max(160, "Máximo 160 caracteres.").optional(),
  emergencyContactRelationship: z.string().trim().max(64, "Máximo 64 caracteres.").optional(),
  emergencyContactPhone: z.string().trim().max(32, "Máximo 32 caracteres.").optional(),
});

export type StudentHealthProfileFormValues = z.infer<typeof studentHealthProfileSchema>;

export const createGuardianSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, "El nombre completo del responsable familiar es obligatorio.")
    .max(160, "Máximo 160 caracteres."),
  email: z
    .string()
    .trim()
    .max(254, "Máximo 254 caracteres.")
    .refine(
      (value) => value === "" || z.string().email().safeParse(value).success,
      "Indique un correo electrónico válido.",
    )
    .optional(),
  phoneNumber: z.string().trim().max(32, "Máximo 32 caracteres.").optional(),
  nationalIdNumber: z.string().trim().max(32, "Máximo 32 caracteres.").optional(),
  secondaryPhoneNumber: z.string().trim().max(32, "Máximo 32 caracteres.").optional(),
  occupation: z.string().trim().max(120, "Máximo 120 caracteres.").optional(),
  workplace: z.string().trim().max(160, "Máximo 160 caracteres.").optional(),
});

export type CreateGuardianFormValues = z.infer<typeof createGuardianSchema>;

export const linkStudentGuardianSchema = z.object({
  guardianId: z.string().uuid("Seleccione un responsable familiar registrado."),
  relationshipType: z
    .string()
    .trim()
    .min(2, "Indique el parentesco o vínculo familiar (ej. Madre, Padre).")
    .max(64, "Máximo 64 caracteres."),
  hasAcademicAccess: z.boolean(),
  hasFinancialResponsibility: z.boolean(),
  hasPickupAuthorization: z.boolean(),
});

export type LinkStudentGuardianFormValues = z.infer<typeof linkStudentGuardianSchema>;

export const enrollStudentSchema = z.object({
  studentId: z.string().uuid("Seleccione un expediente estudiantil activo."),
  sectionId: z.string().uuid("Seleccione una sección con cupos disponibles."),
  admissionType: z.enum(["NewAdmission", "Returning", "Transfer"]).optional(),
  isRepeatingGrade: z.boolean().optional(),
  scholarshipStatus: z.enum(["None", "Partial", "Full"]).optional(),
  scholarshipNotes: z.string().trim().max(240, "Máximo 240 caracteres.").optional(),
  previousSchoolName: z.string().trim().max(160, "Máximo 160 caracteres.").optional(),
  previousSchoolMinerdCode: z.string().trim().max(32, "Máximo 32 caracteres.").optional(),
  initialStatus: z.enum(["Active", "PreEnrolled", "Admitted"]).optional(),
  /** Vacío significa «sin técnica»; solo se envía si el grado es técnico y el módulo está vigente. */
  technicalTrackId: z.union([z.string().uuid(), z.literal("")]).optional(),
});

export type EnrollStudentFormValues = z.infer<typeof enrollStudentSchema>;

export const changeEnrollmentStatusSchema = z
  .object({
    targetStatus: z.enum([
      "PreEnrolled",
      "Admitted",
      "Active",
      "Promoted",
      "Repeated",
      "Transferred",
      "Withdrawn",
    ]),
    reason: z.string().trim().max(300, "Máximo 300 caracteres.").optional(),
  })
  .refine(
    (values) =>
      (values.targetStatus !== "Withdrawn" && values.targetStatus !== "Transferred") ||
      (values.reason ?? "").trim().length >= 3,
    {
      message: "Indique el motivo del retiro o traslado (mínimo 3 caracteres).",
      path: ["reason"],
    },
  );

export type ChangeEnrollmentStatusFormValues = z.infer<typeof changeEnrollmentStatusSchema>;

export const transferStudentSectionSchema = z.object({
  targetSectionId: z.string().uuid("Seleccione la sección de destino para el traslado."),
});

export type TransferStudentSectionFormValues = z.infer<typeof transferStudentSectionSchema>;

/** Cuerpo del POST de matrícula: el campo de técnica solo viaja si se eligió una. */
export function toEnrollRequest(values: EnrollStudentFormValues): EnrollStudentRequest {
  const { technicalTrackId, ...rest } = values;
  return technicalTrackId ? { ...rest, technicalTrackId } : rest;
}
