import Link from "next/link";
import { ArrowUpRight, BookOpen, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { attendanceHref, courseAttendanceState } from "../schemas/attendance-view";
import type { TeacherAttendanceCourseDto } from "../schemas/attendance-types";
import styles from "./attendance.module.css";

export function AttendanceCourses({
  courses,
  date,
  canRecord,
  total,
  query,
  onQueryChange,
}: {
  courses: readonly TeacherAttendanceCourseDto[];
  date: string;
  canRecord: boolean;
  total: number;
  query: string;
  onQueryChange: (value: string) => void;
}) {
  if (!total)
    return (
      <section className={styles.surface}>
        <EmptyState
          variant="school"
          icon={<BookOpen className="size-8" />}
          title="Aún no tienes cursos asignados"
          description="Cuando el colegio te asigne una materia y una sección, podrás registrar su asistencia aquí."
        />
      </section>
    );
  return (
    <section aria-labelledby="attendance-courses-title" className={styles.coursesSection}>
      <div className={styles.sectionHeading}>
        <h2 id="attendance-courses-title" className="text-school-section">
          Mis cursos
        </h2>
        <span role="status" className="text-school-small text-school-secondary">
          {query.trim()
            ? `${courses.length} de ${total} cursos`
            : `${total} ${total === 1 ? "curso asignado" : "cursos asignados"}`}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className={styles.courseSearch}>
          <Search aria-hidden="true" />
          <Input
            type="search"
            aria-label="Buscar cursos"
            placeholder="Buscar materia, grado, sección o año escolar"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </div>
        {query && courses.length > 0 && (
          <Button variant="outline" onClick={() => onQueryChange("")}>
            Limpiar búsqueda
          </Button>
        )}
      </div>
      {!courses.length ? (
        <section className={styles.surface}>
          <EmptyState
            variant="school"
            icon={<Search className="size-8" />}
            title="Sin cursos coincidentes"
            description="Prueba otra materia, grado, sección o año escolar."
            action={
              <Button variant="outline" onClick={() => onQueryChange("")}>
                Limpiar búsqueda
              </Button>
            }
          />
        </section>
      ) : (
        <div className={styles.courses}>
          {courses.map((course) => {
            const state = courseAttendanceState(course);
            return (
              <Link
                key={course.teacherAssignmentId}
                href={attendanceHref(course.teacherAssignmentId, date)}
                className={styles.course}
              >
                <div className={styles.courseTop}>
                  <span aria-hidden="true" className={styles.courseIcon}>
                    <BookOpen />
                  </span>
                  <Badge variant={state.tone}>{state.label}</Badge>
                </div>
                <div className={styles.courseTitle}>
                  <h3 className="text-school-card font-semibold">{course.subjectName}</h3>
                  <p className="text-school-body text-school-secondary">{course.sectionLabel}</p>
                  <p className="text-school-small text-school-muted">
                    {course.academicYearName}
                    {course.isAcademicYearClosed ? " · Año cerrado" : ""}
                  </p>
                </div>
                <div className={styles.courseBottom}>
                  <span className="inline-flex items-center gap-2">
                    <Users className="size-4" aria-hidden="true" />
                    {course.recordedCount}/{course.activeStudentCount} registrados
                  </span>
                  <span className={styles.courseAction}>
                    {course.isAcademicYearClosed || !canRecord ? "Consultar" : "Pasar lista"}
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
