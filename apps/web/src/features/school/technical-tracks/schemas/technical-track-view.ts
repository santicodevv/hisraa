import type { TechnicalPlanDto, TechnicalTrackDto } from "./technical-track-schemas";

export type PlanDrafts = Record<string, string[]>;

export function formatCapacity(capacity: number | null): string {
  return capacity === null ? "Sin límite" : String(capacity);
}

export function formatTrackStatus(isActive: boolean): string {
  return isActive ? "Activa" : "Inactiva";
}

/** «4.º de Secundaria» → «4.º»; si no empieza por número ordinal se conserva el nombre. */
export function shortGradeName(name: string): string {
  return /^\d+\.º/.exec(name)?.[0] ?? name;
}

export function formatModuleCount(count: number): string {
  return count === 0 ? "sin módulos" : count === 1 ? "1 módulo" : `${count} módulos`;
}

export function summarizePlans(plans: readonly TechnicalPlanDto[]): string[] {
  return plans.map(
    (plan) =>
      `${shortGradeName(plan.gradeLevelName)}: ${formatModuleCount(plan.subjectIds.length)}`,
  );
}

/** «4.º: 38/45» con cupo, «4.º: 38 inscritos» sin límite; `null` si no se consultó un año. */
export function formatOccupancy(plan: TechnicalPlanDto, capacity: number | null): string | null {
  if (plan.enrolledCount === undefined) return null;
  const grade = shortGradeName(plan.gradeLevelName);
  if (capacity === null) {
    return `${grade}: ${plan.enrolledCount} ${plan.enrolledCount === 1 ? "inscrito" : "inscritos"}`;
  }
  return `${grade}: ${plan.enrolledCount}/${capacity}`;
}

export function summarizeOccupancy(
  plans: readonly TechnicalPlanDto[],
  capacity: number | null,
): string[] {
  return plans.flatMap((plan) => formatOccupancy(plan, capacity) ?? []);
}

export function buildPlanDrafts(track: TechnicalTrackDto): PlanDrafts {
  return Object.fromEntries(track.plans.map((plan) => [plan.gradeLevelId, [...plan.subjectIds]]));
}

export function toggleSubject(ids: readonly string[], subjectId: string): string[] {
  return ids.includes(subjectId) ? ids.filter((id) => id !== subjectId) : [...ids, subjectId];
}

export function isPlanDirty(saved: readonly string[], draft: readonly string[]): boolean {
  if (saved.length !== draft.length) return true;
  const set = new Set(saved);
  return draft.some((id) => !set.has(id));
}

/** Resumen corto del cupo y el plan para el lector de pantalla y la tabla móvil. */
export function trackPlanTotal(track: TechnicalTrackDto): number {
  return track.plans.reduce((total, plan) => total + plan.subjectIds.length, 0);
}
