export type GuardianDocumentStatus = "PendingDocument" | "PendingReview" | "Verified";
export type GuardianDocumentSlot = "Pdf" | "Front" | "Back";
export type GuardianDocumentMode = "pdf" | "images";

export interface GuardianIdentityFileDto {
  slot: GuardianDocumentSlot;
  id: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  createdAtUtc: string;
}

export interface GuardianIdentityDocumentDto {
  guardianId: string;
  status: GuardianDocumentStatus;
  version: string | null;
  files: GuardianIdentityFileDto[];
  verifiedByUserId: string | null;
  verifiedAtUtc: string | null;
}

export const MAX_GUARDIAN_FILE_BYTES = 10 * 1024 * 1024;

export const guardianDocumentLabels: Record<GuardianDocumentStatus, string> = {
  PendingDocument: "Pendiente de documento",
  PendingReview: "Pendiente de revisión",
  Verified: "Verificado",
};
export const guardianDocumentSlotLabels: Record<GuardianDocumentSlot, string> = {
  Pdf: "Cédula: frente y reverso",
  Front: "Frente de la cédula",
  Back: "Reverso de la cédula",
};

export function validateGuardianDocumentFiles(
  mode: GuardianDocumentMode,
  files: (File | null)[],
): string | null {
  if (files.length !== (mode === "pdf" ? 1 : 2) || files.some((file) => !file)) {
    return mode === "pdf"
      ? "Selecciona un PDF con ambos lados de la cédula."
      : "Selecciona una foto del frente y otra del reverso.";
  }
  for (const file of files) {
    if (!file) continue;
    if (!file.size) return "El archivo está vacío. Selecciona otro archivo.";
    if (file.size > MAX_GUARDIAN_FILE_BYTES) return "Cada archivo puede ocupar hasta 10 MB.";
    const extension = mode === "pdf" ? /\.pdf$/i : /\.(jpe?g|png)$/i;
    const types = mode === "pdf" ? ["application/pdf"] : ["image/jpeg", "image/png"];
    if (!extension.test(file.name) || (file.type && !types.includes(file.type))) {
      return mode === "pdf"
        ? "Selecciona un archivo PDF."
        : "Las fotos deben estar en formato JPG o PNG.";
    }
  }
  return null;
}
