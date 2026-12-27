import type { ModuleAccess } from "@/features/subscriptions/schemas/subscription-schemas";
import { isModuleHidden } from "../../modules/module-access";

export type SettingsTab = "school" | "grading" | "report-cards" | "modules" | "access";
/** Secciones que viven en `/settings`; Calificación tiene su propia ruta. */
export type SettingsSection = Exclude<SettingsTab, "grading">;

export interface SettingsTabLink {
  tab: SettingsTab;
  label: string;
  href: string;
}

const TABS: readonly SettingsTabLink[] = [
  { tab: "school", label: "Colegio", href: "/settings" },
  { tab: "grading", label: "Calificación", href: "/settings/policies" },
  { tab: "report-cards", label: "Boletín", href: "/settings?section=report-cards" },
  { tab: "modules", label: "Módulos", href: "/settings?section=modules" },
  { tab: "access", label: "Mi acceso", href: "/settings?section=access" },
];

/** Pestañas que puede abrir la persona: lo no contratado o sin permiso no aparece. */
export function settingsTabs(
  permissions: readonly string[],
  modules: readonly ModuleAccess[] | null,
): SettingsTabLink[] {
  return TABS.filter(({ tab }) => {
    if (tab === "grading")
      return (
        permissions.includes("institution.academic.manage") && !isModuleHidden(modules, "grading")
      );
    if (tab === "report-cards") return !isModuleHidden(modules, "reportcards");
    return true;
  });
}

/** Sección pedida en la dirección; si no existe o no está disponible, vuelve a Colegio. */
export function resolveSettingsSection(
  requested: string | undefined,
  tabs: readonly SettingsTabLink[],
): SettingsSection {
  // `tools` era el nombre anterior de Módulos: se conserva para enlaces guardados.
  const wanted = requested === "tools" ? "modules" : requested;
  const match = tabs.find((item) => item.tab === wanted && item.tab !== "grading");
  return (match?.tab as SettingsSection | undefined) ?? "school";
}

const MODULE_DESCRIPTIONS: Record<string, string> = {
  students: "Fichas de estudiantes, responsables y documentos.",
  academic: "Años escolares, grados, secciones, materias y docentes.",
  enrollments: "Inscripción, reinscripción y promoción de estudiantes.",
  attendance: "Registro diario de asistencia por clase.",
  grading: "Notas por período y reglas de aprobación.",
  reportcards: "Boletines por período y boletín final.",
  technical: "Técnicas, módulos técnicos y grupos por técnica.",
  moodle: "Conexión con el aula virtual Moodle.",
};

export function moduleDescription(code: string): string | null {
  return MODULE_DESCRIPTIONS[code] ?? null;
}
