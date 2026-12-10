import { z } from "zod";

export const newPasswordSchema = z
  .string()
  .min(12, "Use al menos 12 caracteres.")
  .max(128, "Use como máximo 128 caracteres.")
  .regex(/[a-z]/, "Incluya una minúscula.")
  .regex(/[A-Z]/, "Incluya una mayúscula.")
  .regex(/[0-9]/, "Incluya un número.");
export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Indique un correo válido.").max(254),
});
export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-fA-F0-9]{32}\.[a-fA-F0-9]{64}$/, "El enlace no es válido."),
  newPassword: newPasswordSchema,
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Indique su contraseña actual.").max(256),
  newPassword: newPasswordSchema,
});
export const passwordFormSchema = z.object({
  email: z.string(),
  currentPassword: z.string(),
  newPassword: z.string(),
  confirmPassword: z.string(),
});
export type PasswordFormValues = z.infer<typeof passwordFormSchema>;
export type PasswordAction = "forgot" | "reset" | "change";
