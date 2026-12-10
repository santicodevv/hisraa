import Link from "next/link";
import { ArrowUpRight, BookOpen, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import { GRADING_PERIODS } from "../schemas/grading-types";
import { gradingHref } from "../schemas/grading-view";
import type { TeacherGradingState } from "../hooks/use-teacher-grading";
import styles from "./grading-notebook.module.css";

export function GradingCourses({ state: s }: { state: TeacherGradingState }) {
  if (s.courses === null)
    return (
      <EmptyState
        variant="school"
        title="Las materias no están disponibles"
        description="Actualiza la vista para consultar tus cargas docentes."
      />
    );
  if (!s.courses.length)
    return (
      <EmptyState
        variant="school"
        icon={<BookOpen />}
        title="Aún no tienes materias asignadas"
        description="Tu equipo académico debe asignarte una materia y una sección antes de registrar calificaciones."
      />
    );
  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search aria-hidden="true" />
          <Input
            type="search"
            aria-label="Buscar mis materias"
            placeholder="Buscar materia, sección o año escolar"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
        <span className="text-school-small text-school-secondary" role="status">
          {s.courseList.total} materias
        </span>
      </div>
      {!s.courseList.total ? (
        <EmptyState
          variant="school"
          title="Sin materias coincidentes"
          description="Prueba otra materia, sección o año escolar."
        />
      ) : (
        <div className={styles.courseDirectory}>
          {s.courseList.rows.map((course) => (
            <article key={course.teacherAssignmentId} className={styles.courseStrip}>
              <div>
                <h2 className="text-school-card font-semibold">{course.subjectName}</h2>
                <p className="text-school-body text-school-secondary mt-2">{course.sectionLabel}</p>
                <p className="text-school-small text-school-muted mt-1">
                  {course.academicYearName}
                </p>
              </div>
              <div>
                <p className="text-school-small text-school-secondary mb-3">
                  {
                    GRADING_PERIODS.filter((period) =>
                      course.periodPublications.some(
                        (item) => item.periodCode === period && item.isPublished,
                      ),
                    ).length
                  }{" "}
                  de 4 períodos publicados
                </p>
                <dl className={styles.coursePeriods} aria-label="Publicación por período">
                  {GRADING_PERIODS.map((period) => (
                    <div key={period}>
                      <dt>{period}</dt>
                      <dd>
                        {course.periodPublications.some(
                          (item) => item.periodCode === period && item.isPublished,
                        )
                          ? "Publicado"
                          : "Sin publicar"}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="text-school-label text-school-secondary mt-3">
                  Guardar notas no publica el período. Puedes publicarlo desde el cuaderno.
                </p>
              </div>
              <Link
                href={gradingHref(course.teacherAssignmentId, "P1")}
                aria-label={`${course.isAcademicYearClosed ? "Consultar cuaderno" : "Abrir cuaderno"} de ${course.subjectName}, ${course.sectionLabel}`}
                className="ui-button text-school-button inline-flex min-h-11 items-center justify-between gap-2 font-semibold"
              >
                {course.isAcademicYearClosed ? "Consultar cuaderno" : "Abrir cuaderno"}
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
      {s.courseList.pages > 1 && (
        <SchoolPagination variant="school" {...s.courseList} onPage={s.setPage} />
      )}
    </>
  );
}
