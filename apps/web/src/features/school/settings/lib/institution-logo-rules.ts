import type { InstitutionLogoVariant } from "@/features/school/api/school-api";

/**
 * Reglas de medidas de los logos institucionales. Son las mismas que valida el backend
 * (InstitutionLogoImage): se revisan antes de subir para avisar al momento.
 */
export const INSTITUTION_LOGO_RULES = {
  full: { minRatio: 2, maxRatio: 6, minHeight: 64 },
  compact: { minRatio: 0.9, maxRatio: 1.1, minSide: 128 },
  maxSide: 4000,
  accept: "image/png,image/jpeg",
} as const;

export const INSTITUTION_LOGO_HINTS: Record<InstitutionLogoVariant, string> = {
  full: "Horizontal, de 2 a 6 veces más ancho que alto y mínimo 64 px de alto (recomendado 512 × 128 px). PNG o JPG.",
  compact: "Cuadrado, mínimo 128 × 128 px (recomendado 256 × 256 px). PNG o JPG.",
};

/** Devuelve el motivo de rechazo, o null si la imagen encaja en el espacio del sidebar. */
export function validateInstitutionLogoSize(
  variant: InstitutionLogoVariant,
  width: number,
  height: number,
): string | null {
  const size = `La imagen mide ${width} × ${height} px.`;
  if (width <= 0 || height <= 0) return "No se pudo leer el tamaño de la imagen.";
  if (width > INSTITUTION_LOGO_RULES.maxSide || height > INSTITUTION_LOGO_RULES.maxSide) {
    return `${size} El máximo es ${INSTITUTION_LOGO_RULES.maxSide} px por lado.`;
  }
  const ratio = width / height;
  if (variant === "compact") {
    const rule = INSTITUTION_LOGO_RULES.compact;
    if (ratio < rule.minRatio || ratio > rule.maxRatio) {
      return `El logo del menú compacto debe ser cuadrado. ${size}`;
    }
    if (width < rule.minSide || height < rule.minSide) {
      return `El logo del menú compacto debe medir al menos ${rule.minSide} × ${rule.minSide} px. ${size}`;
    }
    return null;
  }
  const rule = INSTITUTION_LOGO_RULES.full;
  if (ratio < rule.minRatio || ratio > rule.maxRatio) {
    return `El logo grande debe ser horizontal: de 2 a 6 veces más ancho que alto. ${size}`;
  }
  if (height < rule.minHeight) {
    return `El logo grande debe medir al menos ${rule.minHeight} px de alto. ${size}`;
  }
  return null;
}

/** Lee ancho y alto de una imagen del navegador sin subirla. */
export async function readImageSize(file: File): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  try {
    return { width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}
