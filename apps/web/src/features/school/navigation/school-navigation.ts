import type { AppSidebarIconName, AppSidebarNavItem } from "@/components/shell/app-sidebar";
import type { ModuleAccess } from "@/features/subscriptions/schemas/subscription-schemas";
import { isModuleHidden, type SchoolModuleCode } from "@/features/school/modules/module-access";

export type SchoolNavigationTab =
  | "overview"
  | "academic"
  | "students"
  | "admissions"
  | "reinscriptions"
  | "guardians"
  | "grading"
  | "report-cards"
  | "members"
  | "roles"
  | "settings"
  | "moodle"
  | "support-access";
export interface SchoolNavItem {
  tab: SchoolNavigationTab;
  href: string;
  label: string;
  icon: AppSidebarIconName;
  group?: string;
  permission?: string;
  requiredRole?: string;
  /** Módulo comercial del que depende: si el colegio no lo contrató, la pestaña no existe. */
  module?: SchoolModuleCode;
  /** Protege la ruta (permiso y módulo) sin salir en el menú: se abre desde otra pantalla. */
  offMenu?: boolean;
  description?: string;
}
export const SCHOOL_NAV_SECTIONS = {
  main: "Principal",
  management: "Gestión escolar",
  administration: "Administración",
} as const;
export const SCHOOL_NAV_GROUPS = [
  { label: "Estudiantes", icon: "userRound", section: SCHOOL_NAV_SECTIONS.management },
  { label: "Académico", icon: "graduationCap", section: SCHOOL_NAV_SECTIONS.management },
  { label: "Actividad", icon: "calendarDays", section: SCHOOL_NAV_SECTIONS.management },
  { label: "Ajustes", icon: "sliders", section: SCHOOL_NAV_SECTIONS.administration },
] as const satisfies readonly { label: string; icon: AppSidebarIconName; section: string }[];
export const SCHOOL_NAV_ITEMS: SchoolNavItem[] = [
  { tab: "overview", href: "/", label: "Inicio", icon: "home" },
  {
    tab: "students",
    href: "/students",
    module: "students",
    label: "Estudiantes",
    icon: "userRound",
    group: "Estudiantes",
    permission: "institution.students.read",
  },
  {
    tab: "admissions",
    href: "/students/admissions",
    module: "students",
    label: "Inscripciones",
    icon: "clipboardCheck",
    group: "Estudiantes",
    permission: "institution.students.read",
  },
  {
    tab: "reinscriptions",
    href: "/students/reinscriptions",
    module: "enrollments",
    label: "Reinscripciones",
    icon: "clipboardCheck",
    group: "Estudiantes",
    permission: "institution.students.read",
  },
  {
    tab: "guardians",
    href: "/guardians",
    module: "students",
    label: "Responsables",
    icon: "heart",
    group: "Estudiantes",
    permission: "institution.guardians.read",
  },
  {
    tab: "academic",
    href: "/academic/years",
    module: "academic",
    label: "Años escolares",
    icon: "calendarDays",
    group: "Académico",
    permission: "institution.academic.years.read",
  },
  {
    tab: "academic",
    href: "/academic/grades",
    module: "academic",
    label: "Grados y secciones",
    icon: "graduationCap",
    group: "Académico",
    permission: "institution.academic.grades.read",
  },
  {
    tab: "academic",
    href: "/academic/courses",
    module: "academic",
    label: "Cursos",
    icon: "users",
    group: "Académico",
    permission: "institution.academic.courses.read",
  },
  {
    tab: "academic",
    href: "/academic/pending-exams",
    module: "enrollments",
    label: "Exámenes pendientes",
    icon: "clipboardCheck",
    group: "Académico",
    permission: "institution.academic.courses.read",
  },
  {
    tab: "academic",
    href: "/academic/subjects",
    module: "academic",
    label: "Materias",
    icon: "book",
    group: "Académico",
    permission: "institution.academic.subjects.read",
  },
  {
    tab: "academic",
    href: "/academic/technical-tracks",
    module: "technical",
    label: "Técnicas",
    icon: "graduationCap",
    group: "Académico",
    permission: "institution.academic.grades.read",
  },
  {
    tab: "academic",
    href: "/academic/assignments",
    module: "academic",
    label: "Carga docente",
    icon: "users",
    group: "Académico",
    permission: "institution.academic.assignments.read",
  },
  {
    tab: "report-cards",
    href: "/report-cards",
    module: "reportcards",
    label: "Boletines",
    icon: "file",
    group: "Actividad",
    permission: "institution.report-cards.read",
  },
  {
    tab: "settings",
    href: "/settings",
    label: "Configuración",
    icon: "building",
    group: "Ajustes",
    permission: "institution.context.read",
  },
  {
    tab: "members",
    href: "/members",
    label: "Usuarios",
    icon: "users",
    group: "Ajustes",
    permission: "institution.members.read",
  },
  {
    tab: "roles",
    href: "/roles",
    label: "Roles",
    icon: "shieldCheck",
    group: "Ajustes",
    permission: "institution.roles.manage",
    requiredRole: "InstitutionAdmin",
  },
  {
    // Pestaña Calificación de Configuración.
    tab: "settings",
    href: "/settings/policies",
    module: "grading",
    label: "Reglas de calificación",
    icon: "clipboardCheck",
    group: "Ajustes",
    permission: "institution.academic.manage",
    offMenu: true,
  },
  {
    tab: "moodle",
    href: "/moodle",
    module: "moodle",
    label: "Moodle",
    icon: "layers",
    group: "Ajustes",
    permission: "institution.context.read",
  },
];
export function getSchoolNavigationItems(
  permissions: readonly string[],
  roles: readonly { code: string }[] = [],
  modules?: readonly ModuleAccess[] | null,
): AppSidebarNavItem[] {
  return SCHOOL_NAV_ITEMS.filter(
    (item) =>
      !item.offMenu &&
      (!item.permission || permissions.includes(item.permission)) &&
      (!item.requiredRole || roles.some((role) => role.code === item.requiredRole)) &&
      (!item.module || !isModuleHidden(modules, item.module)),
  ).map((item) => ({
    key: item.href,
    href: item.href,
    label: item.label,
    icon: item.icon,
    group: item.group,
  }));
}
export function normalizeSchoolPath(pathname: string): string {
  const path = pathname.replace(/^\/school(?=\/|$)/, "") || "/";
  if (path === "/academic") return "/academic/years";
  if (path === "/evaluations") return "/academic/courses";
  if (path.startsWith("/academic/sections")) return "/academic/grades";
  return path;
}
export function getActiveSchoolNavigationItem(
  items: readonly AppSidebarNavItem[],
  pathname: string,
  fallbackKey = "/",
): AppSidebarNavItem | undefined {
  const path = normalizeSchoolPath(pathname);
  return (
    [...items]
      .sort((a, b) => b.href.length - a.href.length)
      .find(
        (item) => path === item.href || (item.href !== "/" && path.startsWith(item.href + "/")),
      ) ?? items.find((item) => item.key === fallbackKey)
  );
}

/**
 * Pestaña a la que corresponde la ruta y que el usuario NO puede abrir, o null si tiene acceso.
 * Se usa para bloquear la entrada directa por URL, no solo para ocultar el menú.
 */
function matchSchoolNavItem(pathname: string): SchoolNavItem | undefined {
  const path = normalizeSchoolPath(pathname.split(/[?#]/)[0] ?? "/");
  return [...SCHOOL_NAV_ITEMS]
    .filter((item) => item.href !== "/")
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => path === item.href || path.startsWith(item.href + "/"));
}

/**
 * Pestaña de la ruta cuyo módulo el colegio no contrató, o null. Esa ruta no existe para el
 * colegio (404), a diferencia de una pestaña que el rol no incluye.
 */
export function getHiddenModuleNavItem(
  pathname: string,
  modules: readonly ModuleAccess[] | null | undefined,
): SchoolNavItem | null {
  const match = matchSchoolNavItem(pathname);
  return match?.module && isModuleHidden(modules, match.module) ? match : null;
}

export function getDeniedSchoolNavItem(
  pathname: string,
  permissions: readonly string[],
  roles: readonly { code: string }[] = [],
): SchoolNavItem | null {
  const match = matchSchoolNavItem(pathname);
  if (!match) return null;
  const allowed =
    (!match.permission || permissions.includes(match.permission)) &&
    (!match.requiredRole || roles.some((role) => role.code === match.requiredRole));
  return allowed ? null : match;
}
