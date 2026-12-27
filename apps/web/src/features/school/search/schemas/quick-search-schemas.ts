import { COURSES_HREF } from "../../courses/schemas/course-schemas";

export interface StudentQuickSearchItem {
  id: string;
  studentCode: string;
  fullName: string;
  isActive: boolean;
  primaryGuardianName: string | null;
  latestSectionLabel: string | null;
}

export type QuickSearchShortcutIcon =
  "users" | "graduation-cap" | "clipboard-check" | "chart-column" | "calendar-range" | "layers";

export interface QuickSearchShortcut {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: QuickSearchShortcutIcon;
  keywords: readonly string[];
}

export type QuickSearchResultEntry =
  | { kind: "student"; id: string; href: string; item: StudentQuickSearchItem }
  | { kind: "shortcut"; id: string; href: string; item: QuickSearchShortcut };

interface ShortcutDefinition extends QuickSearchShortcut {
  permission: string;
  module: string;
  requiresCourses?: boolean;
}

const SHORTCUT_DEFINITIONS: readonly ShortcutDefinition[] = [
  {
    id: "students",
    label: "Directorio de estudiantes",
    description: "Consultar y gestionar expedientes",
    href: "/students",
    icon: "users",
    keywords: ["estudiantes", "alumnos", "expedientes", "directorio", "responsables"],
    permission: "institution.students.read",
    module: "students",
  },
  {
    id: "courses",
    label: "Cursos y matrículas",
    description: "Ver cursos activos y cupos por sección",
    href: COURSES_HREF,
    icon: "graduation-cap",
    keywords: ["cursos", "matriculas", "inscripciones", "secciones", "cupos"],
    permission: "institution.academic.courses.read",
    module: "academic",
  },
  {
    id: "attendance",
    label: "Pasar lista",
    description: "Registrar asistencia por curso",
    href: COURSES_HREF,
    icon: "clipboard-check",
    keywords: ["asistencia", "pasar lista", "presentes", "ausentes"],
    permission: "institution.attendance.read",
    module: "attendance",
    requiresCourses: true,
  },
  {
    id: "grading",
    label: "Registrar notas",
    description: "Calificaciones y evaluaciones",
    href: COURSES_HREF,
    icon: "chart-column",
    keywords: ["notas", "calificaciones", "evaluaciones", "boletas", "boletines"],
    permission: "institution.grading.read",
    module: "grading",
    requiresCourses: true,
  },
  {
    id: "years",
    label: "Años escolares",
    description: "Organizar años, grados y estructura",
    href: "/academic/years",
    icon: "calendar-range",
    keywords: ["anos escolares", "organizar", "calendario", "estructura", "academico"],
    permission: "institution.academic.years.read",
    module: "academic",
  },
  {
    id: "grades",
    label: "Grados y secciones",
    description: "Configurar grados, secciones y capacidad",
    href: "/academic/grades",
    icon: "layers",
    keywords: ["grados", "secciones", "aulas", "capacidad"],
    permission: "institution.academic.grades.read",
    module: "academic",
  },
];

export function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function buildQuickSearchShortcuts(
  permissions: readonly string[],
  readableModules: readonly string[],
): QuickSearchShortcut[] {
  const canReadCourses =
    permissions.includes("institution.academic.courses.read") &&
    readableModules.includes("academic");

  return SHORTCUT_DEFINITIONS.filter(
    (item) =>
      permissions.includes(item.permission) &&
      readableModules.includes(item.module) &&
      (!item.requiresCourses || canReadCourses),
  ).map(({ id, label, description, href, icon, keywords }) => ({
    id,
    label,
    description,
    href,
    icon,
    keywords,
  }));
}

export function filterQuickSearchShortcuts(
  shortcuts: readonly QuickSearchShortcut[],
  query: string,
): QuickSearchShortcut[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return shortcuts.slice(0, 4);

  return shortcuts.filter((item) => {
    const haystack = normalizeSearchText(
      [item.label, item.description, ...item.keywords].join(" "),
    );
    return haystack.includes(normalized);
  });
}

export function studentQuickSearchHref(studentId: string): string {
  return `/students/${encodeURIComponent(studentId)}?returnTo=%2F`;
}

export function getStudentInitials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}
