"use client";
import { CalendarRange, RefreshCw, Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { cn } from "@/lib/utils";
import { useCourseList } from "../hooks/use-course-list";
import {
  emptyCoursesCopy,
  type CourseListDto,
  type CourseListFilter,
} from "../schemas/course-schemas";
import type { ProblemDetails } from "@/lib/api/types";
import { CourseCard } from "./course-card";
import { TechnicalClassCard } from "./technical-class-card";
import styles from "./courses.module.css";

export interface CourseListWorkspaceProps {
  list: CourseListDto | null;
  problem: ProblemDetails | null;
  canRead: boolean;
}

const FILTER_OPTIONS: readonly { value: CourseListFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "available", label: "Con cupo" },
  { value: "full", label: "Completos" },
];

export function CourseListWorkspace({ list, problem, canRead }: CourseListWorkspaceProps) {
  const s = useCourseList(list);
  // Un docente que solo da técnicas busca entre sus clases; el cupo es solo de los cursos.
  const onlyTechnical = s.total === 0;
  const copy = emptyCoursesCopy(list?.canSeeAllCourses ?? false, !!list?.academicYearId);
  return (
    <div className={styles.workspace} aria-busy={s.refreshing}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeaderText}>
          <h1 className={styles.pageTitle}>Cursos</h1>
          <p className={styles.pageSubtitle}>
            {list?.canSeeAllCourses === false
              ? "Los cursos donde das clase o eres tutor."
              : "Cada sección del año escolar, con sus estudiantes y materias."}
          </p>
        </div>
        <div className={styles.headerActions}>
          {list?.academicYearCode && (
            <span className={styles.yearPill}>
              <CalendarRange size={15} aria-hidden="true" />
              <span>Año escolar {list.academicYearCode}</span>
            </span>
          )}
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={s.refreshing}
            onClick={s.refresh}
          >
            <RefreshCw
              size={15}
              className={s.refreshing ? styles.spin : undefined}
              aria-hidden="true"
            />
            {s.refreshing ? "Actualizando…" : "Actualizar"}
          </button>
        </div>
      </header>

      {problem && <ProblemAlert problem={problem} />}

      {!canRead || !list ? (
        <div className={styles.emptySurface}>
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
                <button
                  type="button"
                  className={styles.secondaryAction}
                  disabled={s.refreshing}
                  onClick={s.refresh}
                >
                  Reintentar
                </button>
              ) : undefined
            }
          />
        </div>
      ) : s.total + s.technicalTotal === 0 ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            icon={<SchoolIcon name="empty-students" />}
            title={copy.title}
            description={copy.description}
          />
        </div>
      ) : (
        <>
          <div className={styles.listToolbar}>
            <div className={styles.listSearch}>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                className={styles.listSearchInput}
                aria-label={onlyTechnical ? "Buscar clase técnica" : "Buscar curso"}
                placeholder={
                  onlyTechnical ? "Buscar por materia o técnica…" : "Buscar por curso o tutor…"
                }
                value={s.query}
                onChange={(event) => s.setQuery(event.target.value)}
              />
            </div>

            {!onlyTechnical && (
              <div className={styles.filterGroup} role="group" aria-label="Filtrar cursos por cupo">
                {FILTER_OPTIONS.map((option) => {
                  const active = s.filter === option.value;
                  const count = s.counts[option.value];
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      className={cn(styles.filterOption, active && styles.filterOptionActive)}
                      onClick={() => s.setFilter(option.value)}
                    >
                      <span>{option.label}</span>
                      <span
                        className={cn(
                          styles.filterCount,
                          active && styles.filterCountActive,
                          "tabular-nums",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <span className={cn(styles.resultsMeta, "tabular-nums")}>
              {onlyTechnical
                ? `${s.technicalClasses.length} de ${s.technicalTotal} ${s.technicalTotal === 1 ? "clase" : "clases"}`
                : `${s.visible} de ${s.total} ${s.total === 1 ? "curso" : "cursos"}`}
            </span>
          </div>

          {s.groups.length + s.technicalClasses.length === 0 ? (
            <div className={styles.emptySurface}>
              <EmptyState
                variant="school"
                className="animate-fade-in-up"
                title={onlyTechnical ? "Ninguna clase coincide" : "Ningún curso coincide"}
                description={
                  onlyTechnical
                    ? "Prueba con otra materia o técnica."
                    : "Prueba con otro nombre de curso, otro tutor o cambia el filtro de cupo."
                }
                action={
                  s.hasActiveFilters ? (
                    <button
                      type="button"
                      className={styles.secondaryAction}
                      onClick={s.clearFilters}
                    >
                      Limpiar filtros
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className={styles.groups}>
              {s.groups.map((group) => (
                <section
                  key={group.gradeLevelId}
                  className={styles.groupSection}
                  aria-label={group.gradeLevelName}
                >
                  <div className={styles.groupHeader}>
                    <h2 className={styles.groupTitle}>
                      <span>{group.gradeLevelName}</span>
                      <span className={cn(styles.groupCount, "tabular-nums")}>
                        {group.courses.length}{" "}
                        {group.courses.length === 1 ? "sección" : "secciones"}
                      </span>
                    </h2>
                    <span className={styles.groupRule} aria-hidden="true" />
                  </div>
                  <div className={styles.grid}>
                    {group.courses.map((course, index) => (
                      <CourseCard key={course.sectionId} course={course} index={index} />
                    ))}
                  </div>
                </section>
              ))}
              {s.technicalClasses.length > 0 && (
                <section className={styles.groupSection} aria-label="Clases técnicas">
                  <div className={styles.groupHeader}>
                    <h2 className={styles.groupTitle}>
                      <span>Clases técnicas</span>
                      <span className={cn(styles.groupCount, "tabular-nums")}>
                        {s.technicalClasses.length}{" "}
                        {s.technicalClasses.length === 1 ? "clase" : "clases"}
                      </span>
                    </h2>
                    <span className={styles.groupRule} aria-hidden="true" />
                  </div>
                  <div className={styles.grid}>
                    {s.technicalClasses.map((item, index) => (
                      <TechnicalClassCard
                        key={item.teacherAssignmentId}
                        item={item}
                        index={index}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
