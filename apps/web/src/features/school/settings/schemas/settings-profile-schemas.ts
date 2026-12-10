import { z } from "zod";
import type { InstitutionProfileDto, UpdateInstitutionProfileRequest } from "@/lib/api/types";

export const institutionProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "El nombre del colegio debe tener al menos 3 caracteres.")
    .max(160, "El nombre del colegio no puede superar 160 caracteres."),
  contactEmail: z
    .string()
    .trim()
    .max(254, "El correo de contacto no puede superar 254 caracteres.")
    .refine(
      (value) => value === "" || z.email().safeParse(value).success,
      "Introduce un correo de contacto válido.",
    ),
  phone: z.string().trim().max(40, "El teléfono no puede superar 40 caracteres."),
  address: z.string().trim().max(300, "La dirección no puede superar 300 caracteres."),
});

export type InstitutionProfileFormValues = z.infer<typeof institutionProfileSchema>;

export function toInstitutionProfileFormValues(
  profile: InstitutionProfileDto,
): InstitutionProfileFormValues {
  return {
    name: profile.name,
    contactEmail: profile.contactEmail ?? "",
    phone: profile.phone ?? "",
    address: profile.address ?? "",
  };
}

export function toUpdateInstitutionProfileRequest(
  values: InstitutionProfileFormValues,
  version: number,
): UpdateInstitutionProfileRequest {
  return {
    name: values.name.trim(),
    contactEmail: values.contactEmail.trim() || null,
    phone: values.phone.trim() || null,
    address: values.address.trim() || null,
    version,
  };
}
