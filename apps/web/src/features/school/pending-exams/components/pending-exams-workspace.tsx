"use client";
import { CalendarRange, Info, RefreshCw, Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import type { ProblemDetails } from "@/lib/api/types";
import { usePendingExams } from "../hooks/use-pending-exams";
import {
  PENDING_EXAM_FILTERS,
  PENDING_EXAMS_PAGE_SIZE,
  filterCount,
  pendingExamKey,
  type PendingExamListDto,
} from "../schemas/pending-exam-schemas";
import { PendingExamRetryDialog } from "./pending-exam-retry-dialog";
import { PendingExamRow } from "./pending-exam-row";
import styles from "./pending-exams.module.css";

export interface PendingExamsWorkspaceProps {
  list: PendingExamListDto | null;
  problem: ProblemDetails | null;
  canRead: boolean;
  csrfToken: string;
}

export function PendingExamsWorkspace({
  list,
  problem,
  canRead,
  csrfToken,
}: PendingExamsWorkspaceProps) {
  const s = usePendingExams(list, csrfToken);
  const data = s.list;
  const shownProblem = s.problem ?? problem;
  const everything = filterCount(data, "all");
  const pages = data ? Math.max(1, Math.ceil(data.total / PENDING_EXAMS_PAGE_SIZE)) : 1;
  return (
    <div className={styles.workspace} aria-busy={s.loading}>
      <header className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Exámenes pendientes</h1>
          <p className={styles.pageSubtitle}>
            {data?.isAdministration === false
              ? "Estudiantes de tus cursos que deben tu materia del año anterior."
              : "Estudiantes que pasaron de grado debiendo asignaturas del año anterior."}
          </p>
        </div>
        <div className={styles.headerActions}>
          {data?.academicYearCode && (
            <span className={styles.yearPill}>
              <CalendarRange size={15} aria-hidden="true" />
              Año escolar {data.academicYearCode}
            </span>
          )}
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={s.loading}
            onClick={s.refresh}
          >
            <RefreshCw
              size={15}
              className={s.loading ? styles.spin : undefined}
              aria-hidden="true"
            />
            {s.loading ? "Actualizando…" : "Actualizar"}
          </button>
        </div>
      </header>

      {shownProblem && <ProblemAlert problem={shownProblem} />}

      {!canRead || !data ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            title={
              shownProblem
                ? "No se pudo cargar la información"
                : "Sin permiso para ver esta sección"
            }
            description={
              shownProblem
                ? "Vuelve a intentarlo en unos segundos."
                : "Tu equipo de administración puede revisar los accesos de tu cuenta."
            }
          />
        </div>
      ) : everything === 0 && !s.search ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            icon={<SchoolIcon name="empty-students" />}
            title="Nadie debe asignaturas este año"
            description="Aquí aparecen los estudiantes reinscritos como «Promovido con asignaturas pendientes» para registrar su examen."
          />
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div className={styles.searchField}>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                aria-label="Buscar estudiante o asignatura"
                placeholder="Buscar por estudiante, código o asignatura…"
                value={s.search}
                onChange={(event) => s.changeSearch(event.target.value)}
              />
            </div>
            <div className={styles.filterGroup} role="group" aria-label="Filtrar por estado">
              {PENDING_EXAM_FILTERS.map((option) => {
                const active = s.status === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    className={styles.filterOption}
                    data-active={active}
                    onClick={() => s.changeStatus(option.value)}
                  >
                    {option.label}
                    <span className={styles.filterCount}>{filterCount(data, option.value)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <p className={styles.helpNote}>
            <Info size={14} aria-hidden="true" />
            Registra la nota el docente de la materia en el curso actual del estudiante. Si reprueba
            y la administración no da otra oportunidad, repite el grado automáticamente.
          </p>

          {data.items.length === 0 ? (
            <div className={styles.emptySurface}>
              <EmptyState
                variant="school"
                className="animate-fade-in-up"
                title="Sin resultados"
                description="Prueba otro filtro o cambia la búsqueda."
              />
            </div>
          ) : (
            <ul className={styles.list} key={`${s.status}-${data.page}`}>
              {data.items.map((item, index) => (
                <PendingExamRow key={pendingExamKey(item)} state={s} item={item} index={index} />
              ))}
            </ul>
          )}

          {data.total > 0 && (
            <footer className={styles.pager}>
              <span>
                Mostrando {(data.page - 1) * PENDING_EXAMS_PAGE_SIZE + 1}–
                {(data.page - 1) * PENDING_EXAMS_PAGE_SIZE + data.items.length} de {data.total}
              </span>
              {pages > 1 && (
                <nav className={styles.pagerNav} aria-label="Páginas de exámenes pendientes">
                  <button
                    type="button"
                    className={styles.secondaryAction}
                    disabled={s.loading || data.page <= 1}
                    onClick={() => s.changePage(data.page - 1)}
                  >
                    Anterior
                  </button>
                  <span className={styles.pagerPage}>
                    {data.page} / {pages}
                  </span>
                  <button
                    type="button"
                    className={styles.secondaryAction}
                    disabled={s.loading || data.page >= pages}
                    onClick={() => s.changePage(data.page + 1)}
                  >
                    Siguiente
                  </button>
                </nav>
              )}
            </footer>
          )}
        </>
      )}
      <PendingExamRetryDialog state={s} />
    </div>
  );
}
