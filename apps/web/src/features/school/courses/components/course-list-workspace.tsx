"use client";
import { Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCourseList } from "../hooks/use-course-list";
import { emptyCoursesCopy, type CourseListDto } from "../schemas/course-schemas";
import type { ProblemDetails } from "@/lib/api/types";
import { CourseCard } from "./course-card";
import styles from "./courses.module.css";

export interface CourseListWorkspaceProps {
  list: CourseListDto | null;
  problem: ProblemDetails | null;
  canRead: boolean;
}

export function CourseListWorkspace({ list, problem, canRead }: CourseListWorkspaceProps) {
  const s = useCourseList(list);
  const copy = emptyCoursesCopy(list?.canSeeAllCourses ?? false, !!list?.academicYearId);
  return (
    <div className={styles.workspace} aria-busy={s.refreshing}>
      <header className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 basis-full lg:flex-1 lg:basis-0">
          <h1 className="text-school-page">Cursos</h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            {list?.canSeeAllCourses === false
              ? "Los cursos donde das clase o eres tutor."
              : "Cada sección del año escolar, con sus estudiantes y materias."}
          </p>
        </div>
        {list?.academicYearCode && (
          <Badge variant="outline" className={styles.yearBadge}>
            Año escolar {list.academicYearCode}
          </Badge>
        )}
        <Button variant="outline" disabled={s.refreshing} onClick={s.refresh}>
          <SchoolIcon name="refresh" />
          {s.refreshing ? "Actualizando…" : "Actualizar"}
        </Button>
      </header>
      {problem && <ProblemAlert problem={problem} />}
      {!canRead || !list ? (
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          title={
            problem ? "No se pudo cargar la información" : "Sin permiso para consultar los cursos"
          }
          description={
            problem
              ? "Vuelve a intentarlo para obtener los cursos del colegio."
              : "Tu equipo de administración puede revisar los accesos de tu cuenta."
          }
          action={
            problem ? (
              <Button variant="outline" disabled={s.refreshing} onClick={s.refresh}>
                Reintentar
              </Button>
            ) : undefined
          }
        />
      ) : s.total === 0 ? (
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          icon={<SchoolIcon name="empty-students" />}
          title={copy.title}
          description={copy.description}
        />
      ) : (
        <>
          <div className={styles.toolbar}>
            <div className={styles.search}>
              <Search size={16} aria-hidden="true" />
              <Input
                type="search"
                aria-label="Buscar curso"
                placeholder="Buscar por curso o tutor"
                value={s.query}
                onChange={(event) => s.setQuery(event.target.value)}
              />
            </div>
            <span className="text-school-small text-school-secondary">
              {s.visible} de {s.total} {s.total === 1 ? "curso" : "cursos"}
            </span>
          </div>
          {s.groups.length === 0 ? (
            <EmptyState
              variant="school"
              className="animate-fade-in-up"
              title="Ningún curso coincide"
              description="Prueba con otro nombre de curso o tutor."
            />
          ) : (
            <div className={styles.groups}>
              {s.groups.map((group) => (
                <section key={group.gradeLevelId} aria-label={group.gradeLevelName}>
                  <h2 className={styles.groupTitle}>
                    {group.gradeLevelName}
                    <span className={styles.groupCount}>
                      {group.courses.length} {group.courses.length === 1 ? "sección" : "secciones"}
                    </span>
                  </h2>
                  <div className={styles.grid}>
                    {group.courses.map((course, index) => (
                      <CourseCard key={course.sectionId} course={course} index={index} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
