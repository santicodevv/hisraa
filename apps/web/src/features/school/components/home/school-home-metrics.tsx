import Link from "next/link";
import { Armchair, CalendarCheck, Layers3, Users } from "lucide-react";
import { getEnrollmentTrend } from "../../hooks/use-school-dashboard";
import type { SchoolDashboardMonth } from "../../schemas/school-dashboard-types";
import styles from "./school-home.module.css";

const numberFormat = new Intl.NumberFormat("es-DO");

function buildSparkPath(values: readonly number[]): string | null {
  if (values.length < 2) return null;
  const low = Math.min(...values);
  const high = Math.max(...values);
  if (high === low) return null;
  const points = values.map((value, index) => [
    (index * 240) / Math.max(1, values.length - 1),
    35 - (26 * (value - low)) / (high - low),
  ]);
  let path = `M${points[0][0]} ${points[0][1]}`;
  for (let index = 1; index < points.length; index += 1) {
    const [prevX, prevY] = points[index - 1];
    const [x, y] = points[index];
    const mid = (prevX + x) / 2;
    path += ` C${mid} ${prevY} ${mid} ${y} ${x} ${y}`;
  }
  return path;
}

export function SchoolHomeMetrics({
  students,
  activeStudentsTrend,
  enrollments,
  sections,
  seats,
  capacity,
  yearCode,
  activeEnrollmentChart,
  canReadStudents,
  canReadCourses,
  canReadGrades,
}: {
  students: number | null;
  activeStudentsTrend: readonly number[];
  enrollments: number | null;
  sections: number | null;
  seats: number | null;
  capacity: number;
  yearCode?: string;
  activeEnrollmentChart: readonly SchoolDashboardMonth[];
  canReadStudents: boolean;
  canReadCourses: boolean;
  canReadGrades: boolean;
}) {
  const trend =
    activeEnrollmentChart.length > 1 ? getEnrollmentTrend(activeEnrollmentChart, 6) : [];

  const items = [
    {
      label: "Estudiantes activos",
      value: students,
      note: "Expedientes permanentes",
      icon: Users,
      href: canReadStudents ? "/students" : undefined,
      sparkValues: activeStudentsTrend,
    },
    {
      label: "Matrículas vigentes",
      value: enrollments,
      note: yearCode ? "Año escolar " + yearCode : "Sin año escolar seleccionado",
      icon: CalendarCheck,
      href: canReadCourses ? "/academic/courses" : undefined,
      sparkValues: trend.map((item) => item.total),
    },
    {
      label: "Secciones habilitadas",
      value: sections,
      note: "Año seleccionado",
      icon: Layers3,
      href: canReadGrades ? "/academic/grades" : undefined,
      sparkValues: [] as readonly number[],
    },
    {
      label: "Cupos disponibles",
      value: seats,
      note:
        seats === null
          ? "Según la capacidad registrada"
          : "De " + numberFormat.format(capacity) + " cupos",
      icon: Armchair,
      href: canReadCourses ? "/academic/courses" : undefined,
      sparkValues: trend.map((item) => Math.max(0, capacity - item.total)),
    },
  ];

  return (
    <ul className={styles.metrics} aria-label="Indicadores escolares">
      {items.map(({ label, value, note, href, icon: Icon, sparkValues }, index) => {
        const sparkColor = index % 2 === 1 ? "#0ea5e9" : "#2563EB";
        const sparkPath = buildSparkPath(sparkValues);
        const details = (
          <>
            <span className={styles.metricLabel}>{label}</span>
            <strong className={styles.metricValue}>
              {value === null ? (
                <span aria-label="Información no disponible">—</span>
              ) : (
                numberFormat.format(value)
              )}
            </strong>
            <span className={styles.metricNote}>{note}</span>
            <span className={styles.metricIcon}>
              <Icon size={20} strokeWidth={1.85} aria-hidden="true" />
            </span>
            {sparkPath && (
              <svg
                aria-hidden="true"
                viewBox="0 0 240 46"
                preserveAspectRatio="none"
                className={styles.spark}
              >
                <path d={sparkPath + " V48 H0 Z"} fill={sparkColor} opacity=".045" />
                <path
                  d={sparkPath}
                  stroke={sparkColor}
                  strokeWidth="1.75"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            )}
          </>
        );
        const cardStyle = { animationDelay: `${index * 45}ms` };
        return (
          <li key={label}>
            {href ? (
              <Link href={href} className={styles.metric} style={cardStyle}>
                {details}
              </Link>
            ) : (
              <div className={styles.metric} style={cardStyle}>
                {details}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
