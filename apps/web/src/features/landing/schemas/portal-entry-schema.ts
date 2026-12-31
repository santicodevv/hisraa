import { z } from "zod";
import { isValidTenantSlug } from "@/lib/tenancy/host";

/** Acepta el nombre corto o la dirección completa pegada desde un correo. */
export function normalizePortalSlug(input: string): string {
  const withoutProtocol = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "");
  return withoutProtocol.split(/[./:?#]/)[0] ?? "";
}

export const portalSlugSchema = z
  .string()
  .transform(normalizePortalSlug)
  .pipe(
    z
      .string()
      .min(1, "Escribe el nombre corto de tu colegio.")
      .refine(
        (slug) => slug === "" || isValidTenantSlug(slug),
        "Usa solo letras sin tilde, números y guiones, como en colegio-san-jose.",
      ),
  );
