import Link from "next/link";
import { CalendarRange, ChartColumn, ChevronRight, ClipboardCheck, Search } from "lucide-react";
import { COURSES_HREF } from "../../courses/schemas/course-schemas";
import { SchoolHomePanel } from "./school-home-panel";
import styles from "./school-home.module.css";

const tasks = [
  {
    label: "Pasar lista",
    href: COURSES_HREF,
    permission: "institution.attendance.read",
    module: "attendance",
    icon: ClipboardCheck,
  },
  {
    label: "Registrar notas",
    href: COURSES_HREF,
    permission: "institution.grading.read",
    module: "grading",
    icon: ChartColumn,
  },
  {
    label: "Buscar estudiante",
    href: "/students",
    permission: "institution.students.read",
    module: "students",
    icon: Search,
  },
  {
    label: "Organizar el año",
    href: "/academic/years",
    permission: "institution.academic.years.read",
    module: "academic",
    icon: CalendarRange,
  },
] as const;

export function SchoolHomeActions({
  permissions,
  readableModules,
}: {
  permissions: readonly string[];
  readableModules: readonly string[];
}) {
  const available = tasks.filter(
    (task) =>
      permissions.includes(task.permission) &&
      readableModules.includes(task.module) &&
      (task.href !== COURSES_HREF ||
        (permissions.includes("institution.academic.courses.read") &&
          readableModules.includes("academic"))),
  );

  if (!available.length)
    return (
      <SchoolHomePanel title="Accesos rápidos">
        <p className={styles.panelDescription}>No tienes tareas disponibles con esta cuenta.</p>
      </SchoolHomePanel>
    );

  return (
    <SchoolHomePanel title="Accesos rápidos">
      <nav aria-label="Accesos rápidos" className={styles.actions}>
        {available.map(({ label, href, icon: Icon }) => (
          <Link key={label} href={href}>
            <Icon size={19} aria-hidden="true" />
            <span>{label}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </SchoolHomePanel>
  );
}
