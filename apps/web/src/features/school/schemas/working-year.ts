/** Año de trabajo del portal: lo elige el usuario y el servidor lo valida contra los años del colegio. */
export const WORKING_YEAR_COOKIE = "hisraa_school_year";
const WORKING_YEAR_MAX_AGE = 60 * 60 * 24 * 365;

export interface SchoolYearOptionDto {
  id: string;
  code: string;
  startDate: string;
  endDate: string;
  isClosed: boolean;
}

export interface SchoolYearOptionsDto {
  currentYearId: string | null;
  nextYearId: string | null;
  years: SchoolYearOptionDto[];
}

export interface WorkingYear {
  years: SchoolYearOptionDto[];
  currentYearId: string | null;
  nextYearId: string | null;
  /** Año elegido válido; sin elección válida, el año actual. */
  selectedYearId: string | null;
  selected: SchoolYearOptionDto | null;
}

const EMPTY: SchoolYearOptionsDto = { currentYearId: null, nextYearId: null, years: [] };

export function resolveWorkingYear(
  options: SchoolYearOptionsDto | null,
  requested?: string | null,
): WorkingYear {
  const { years, currentYearId, nextYearId } = options ?? EMPTY;
  const selected =
    years.find((year) => year.id === requested) ??
    years.find((year) => year.id === currentYearId) ??
    years[0] ??
    null;
  return { years, currentYearId, nextYearId, selectedYearId: selected?.id ?? null, selected };
}

/** Cookie de preferencia (no es credencial): host del colegio, un año de duración. */
export function workingYearCookie(yearId: string): string {
  return `${WORKING_YEAR_COOKIE}=${encodeURIComponent(yearId)}; Path=/; Max-Age=${WORKING_YEAR_MAX_AGE}; SameSite=Lax`;
}
