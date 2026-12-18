import type { AcademicYearDto } from "@/lib/api/types";

const dateKey = (value: string) => value.slice(0, 10);

function addYear(date: string): string {
  const [year, month, day] = dateKey(date).split("-").map(Number);
  const shifted = new Date(Date.UTC(year + 1, month - 1, day));
  // 29 de febrero pasa al 28 si el año siguiente no es bisiesto.
  if (shifted.getUTCMonth() !== month - 1) shifted.setUTCDate(0);
  return shifted.toISOString().slice(0, 10);
}

/** "2026-2027" → "2027-2028"; otros formatos reciben "-SIG", igual que el servidor. */
export function suggestNextYearCode(code: string): string {
  const match = /^(\d{4})-(\d{4})$/.exec(code.trim());
  return match ? `${Number(match[1]) + 1}-${Number(match[2]) + 1}` : `${code.trim()}-SIG`;
}

export interface NextYearPlan {
  /** Año siguiente que ya existe; si es null, se creará con los datos sugeridos. */
  existing: AcademicYearDto | null;
  code: string;
  startDate: string;
  endDate: string;
  sourceSections: number;
}

/** Qué hará «Preparar año siguiente» para el año dado, con la misma regla que el servidor. */
export function planNextYear(
  source: AcademicYearDto,
  years: readonly AcademicYearDto[],
): NextYearPlan {
  const existing =
    [...years]
      .filter((year) => dateKey(year.startDate) > dateKey(source.startDate))
      .sort((a, b) => dateKey(a.startDate).localeCompare(dateKey(b.startDate)))[0] ?? null;
  return {
    existing,
    code: existing?.code ?? suggestNextYearCode(source.code),
    startDate: existing ? dateKey(existing.startDate) : addYear(source.startDate),
    endDate: existing ? dateKey(existing.endDate) : addYear(source.endDate),
    sourceSections: source.sectionsCount,
  };
}
