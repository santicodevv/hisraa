import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .min(1, "Ingresa un correo electrónico institucional válido.")
    .email("Ingresa un correo electrónico institucional válido."),
  password: z.string().min(1, "Por favor, escribe tu contraseña."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
