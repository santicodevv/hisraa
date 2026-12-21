import type {
  ModuleAccess,
  ModuleState,
} from "@/features/subscriptions/schemas/subscription-schemas";

/** Códigos de módulo comercial que usa el portal escolar. */
export type SchoolModuleCode =
  | "students"
  | "academic"
  | "enrollments"
  | "attendance"
  | "grading"
  | "reportcards"
  | "moodle"
  | "technical";

type Modules = readonly ModuleAccess[] | null | undefined;

/**
 * Único punto de verdad del portal para saber si un módulo se muestra.
 * Devuelve `null` cuando no se conocen los módulos (por ejemplo, si falló la consulta):
 * en ese caso el portal no oculta nada y cada pantalla muestra su propio error.
 */
export function moduleState(modules: Modules, code: SchoolModuleCode): ModuleState | null {
  if (!modules) return null;
  const access = modules.find((item) => item.code === code);
  if (!access) return "Disabled";
  if (access.state) return access.state;
  // Compatibilidad con respuestas sin `state`.
  return access.canWrite ? "Enabled" : access.canRead ? "ReadOnly" : "Disabled";
}

/** El módulo no está contratado: no debe aparecer en menú, rutas, pestañas, accesos ni búsquedas. */
export function isModuleHidden(modules: Modules, code: SchoolModuleCode): boolean {
  return moduleState(modules, code) === "Disabled";
}

/** Se puede consultar: contratado y vigente, o en solo lectura por suscripción vencida. */
export function canReadModule(modules: Modules, code: SchoolModuleCode): boolean {
  const state = moduleState(modules, code);
  return state === "Enabled" || state === "ReadOnly";
}

/** Se puede editar: contratado y con la suscripción vigente. */
export function canWriteModule(modules: Modules, code: SchoolModuleCode): boolean {
  return moduleState(modules, code) === "Enabled";
}
