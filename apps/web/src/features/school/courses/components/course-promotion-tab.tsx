"use client";
import { CircleCheck, Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useCoursePromotion } from "../hooks/use-course-promotion";
import { PROMOTION_FILTER_LABELS, type PromotionFilter } from "../schemas/course-promotion-schemas";
import type { CourseSummaryDto } from "../schemas/course-schemas";
import { CoursePromotionPagination } from "./course-promotion-pagination";
import { CoursePromotionRow } from "./course-promotion-row";
import { CoursePromotionSummary } from "./course-promotion-summary";
import styles from "./courses.module.css";

const PROMOTION_FILTERS = Object.keys(PROMOTION_FILTER_LABELS) as PromotionFilter[];

export function CoursePromotionTab({
  course,
  csrfToken,
}: {
  course: CourseSummaryDto;
  csrfToken: string;
}) {
  const s = useCoursePromotion(course.sectionId, csrfToken);
  if (s.loading && !s.data)
    return (
      <div role="status" aria-label="Consultando la promoción del curso" className={styles.pTab}>
        <div className={styles.pSkeletonRow}>
          <Skeleton className="h-11 flex-1 rounded-[10px]" />
          <Skeleton className="h-11 flex-1 rounded-[10px]" />
          <Skeleton className="h-11 flex-1 rounded-[10px]" />
          <Skeleton className="h-11 flex-1 rounded-[10px]" />
        </div>
        <Skeleton className="h-24 rounded-[12px]" />
        <Skeleton className="h-24 rounded-[12px]" />
        <Skeleton className="h-24 rounded-[12px]" />
      </div>
    );
  if (!s.data)
    return (
      <div className="flex flex-col gap-3">
        {s.problem && <ProblemAlert problem={s.problem} />}
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            title="No se pudo cargar la promoción"
            description="Vuelve a intentarlo en unos segundos."
            action={
              <button type="button" className={styles.secondaryAction} onClick={s.reload}>
                Reintentar
              </button>
            }
          />
        </div>
      </div>
    );
  const accepting = s.bulk !== null;
  const acceptDisabled = !s.canDecide || s.acceptableCount === 0 || s.locked;
  return (
    <section className={styles.pTab} aria-label="Promoción del curso" aria-busy={s.loading}>
      <CoursePromotionSummary
        counts={s.counts}
        available={s.options.map((option) => option.value)}
      />
      {!s.data.canDecide && (
        <p className={styles.promoAwait} role="status">
          Solo el tutor del curso o la administración pueden decidir la promoción.
        </p>
      )}
      <div className={styles.pToolbar}>
        <div className={styles.pSearch}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className={styles.pSearchInput}
            aria-label="Buscar estudiante"
            placeholder="Buscar por nombre o matrícula…"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
        <div className={styles.pFilterGroup} role="group" aria-label="Filtrar estudiantes">
          {PROMOTION_FILTERS.map((value) => {
            const active = s.filter === value;
            const count = s.counts[value];
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                className={cn(styles.pFilterBtn, active && styles.pFilterBtnActive)}
                onClick={() => s.setFilter(value)}
              >
                <span>{PROMOTION_FILTER_LABELS[value]}</span>
                <span className="tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className={styles.pAcceptAll}
          disabled={acceptDisabled}
          onClick={() => void s.acceptAll()}
        >
          <CircleCheck size={15} aria-hidden="true" />
          {accepting ? (
            `Aceptando… ${s.bulk?.done}/${s.bulk?.total}`
          ) : (
            <>
              <span className={styles.pLongLabel}>
                Aceptar todas las sugerencias ({s.acceptableCount})
              </span>
              <span className={styles.pShortLabel}>Aceptar sugerencias ({s.acceptableCount})</span>
            </>
          )}
        </button>
      </div>
      {accepting && (
        <progress
          className={styles.pProgress}
          value={s.bulk?.done}
          max={s.bulk?.total}
          aria-label="Progreso de aceptación"
        />
      )}
      {s.paged.total === 0 ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            icon={<SchoolIcon name="empty-students" />}
            title={
              s.data.rows.length === 0
                ? "Este curso no tiene estudiantes"
                : "Ningún estudiante coincide"
            }
            description={
              s.data.rows.length === 0
                ? "Cuando haya estudiantes inscritos aparecerán aquí."
                : "Prueba con otro nombre, matrícula o filtro."
            }
          />
        </div>
      ) : (
        <>
          <ul className={styles.pList} key={`${s.paged.page}-${s.filter}`}>
            {s.paged.items.map((row, index) => (
              <CoursePromotionRow key={row.enrollmentId} row={row} index={index} state={s} />
            ))}
          </ul>
          <CoursePromotionPagination page={s.paged} onPage={s.setPage} />
        </>
      )}
    </section>
  );
}
