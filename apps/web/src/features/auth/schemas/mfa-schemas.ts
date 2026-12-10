import { z } from "zod";

export const enableMfaSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, "Ingresa el código de 6 dígitos de tu aplicación autenticadora.")
    .max(16, "Código inválido."),
});

export const mfaSensitiveActionSchema = z.object({
  currentPassword: z.string().min(1, "La contraseña actual es obligatoria."),
  code: z
    .string()
    .trim()
    .min(6, "Ingresa un código TOTP de 6 dígitos o un código de recuperación.")
    .max(32, "Código inválido."),
});

export type EnableMfaValues = z.infer<typeof enableMfaSchema>;
export type MfaSensitiveActionValues = z.infer<typeof mfaSensitiveActionSchema>;

export interface MfaStatus {
  isEnabled: boolean;
  enrolledAtUtc: string | null;
  remainingRecoveryCodesCount: number;
}

export interface MfaSetupData {
  manualEntryKey: string;
  otpauthUri: string;
  issuer: string;
  accountName: string;
}

export interface MfaEnableResponse {
  enabled: boolean;
  recoveryCodes: string[];
  sessionRefreshed: boolean;
}

export interface MfaRecoveryCodesResponse {
  recoveryCodes: string[];
}
