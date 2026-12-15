"use client";
import { CircleCheck, Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { placementShiftLabel } from "../../enrollments/schemas/placement-schemas";
import { useCoursePromotion } from "../hooks/use-course-promotion";
import {
  PROMOTION_FILTER_LABELS,
  promotionTitle,
  type PromotionFilter,
} from "../schemas/course-promotion-schemas";
import type { CourseSummaryDto } from "../schemas/course-schemas";
import { CoursePromotionPagination } from "./course-promotion-pagination";
import { CoursePromotionRow } from "./course-promotion-row";
import { CoursePromotionSummary } from "./course-promotion-summary";
import styles from "./courses.module.css";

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
      <p role="status" className="text-school-small text-school-secondary animate-fade-in-up p-4">
        Consultando la promoción del curso…
      </p>
    );
  if (!s.data)
    return (
      <div className="flex flex-col gap-3">
        {s.problem && <ProblemAlert problem={s.problem} />}
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          title="No se pudo cargar la promoción"
          description="Vuelve a intentarlo en unos segundos."
          action={
            <Button variant="outline" onClick={s.reload}>
              Reintentar
            </Button>
          }
        />
      </div>
    );
  const title = promotionTitle(s.data);
  const subtitle = [
    `Año escolar ${s.data.yearCode}`,
    placementShiftLabel(course.shift),
    course.tutorName ? `Tutor: ${course.tutorName}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const filters = (Object.keys(PROMOTION_FILTER_LABELS) as PromotionFilter[]).map((value) => ({
    value,
    label: `${PROMOTION_FILTER_LABELS[value]} (${s.counts[value === "all" ? "all" : value]})`,
  }));
  const accepting = s.bulk !== null;
  const acceptDisabled = !s.canDecide || s.acceptableCount === 0 || s.locked;
  return (
    <section className={styles.pTab} aria-label="Promoción del curso" aria-busy={s.loading}>
      <header className={styles.pHeader}>
        <h2 className={styles.pTitle}>
          <span className={styles.pLongLabel}>{title.full}</span>
          <span className={styles.pShortLabel}>{title.short}</span>
        </h2>
        <p className={styles.pSubtitle}>{subtitle}</p>
      </header>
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
          <Search size={16} aria-hidden="true" />
          <Input
            type="search"
            aria-label="Buscar estudiante"
            placeholder="Buscar por nombre o matrícula…"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
        <SegmentedControl
          name="promotion-filter"
          label="Filtrar estudiantes"
          className={styles.pFilter}
          value={s.filter}
          onValueChange={(value) => s.setFilter(value as PromotionFilter)}
          options={filters}
        />
        <button
          type="button"
          className={styles.pAcceptAll}
          disabled={acceptDisabled}
          onClick={() => void s.acceptAll()}
        >
          <CircleCheck size={16} aria-hidden="true" />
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
