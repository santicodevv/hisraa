"use client";
import { Search } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SchoolPagination } from "../../components/school-pagination";
import { useCoursePromotion } from "../hooks/use-course-promotion";
import { CoursePromotionRow } from "./course-promotion-row";
import styles from "./courses.module.css";

export function CoursePromotionTab({
  sectionId,
  csrfToken,
}: {
  sectionId: string;
  csrfToken: string;
}) {
  const s = useCoursePromotion(sectionId, csrfToken);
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
  const { summary } = s;
  return (
    <section className={styles.panel} aria-label="Promoción del curso" aria-busy={s.loading}>
      <div className={styles.panelHead}>
        <div className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <Input
            type="search"
            aria-label="Buscar estudiante"
            placeholder="Buscar por nombre o código"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
        <span className="text-school-small text-school-secondary flex-1">
          {summary.decided} de {summary.total} decididos
          {summary.awaiting > 0 ? ` · ${summary.awaiting} esperan notas` : ""}
        </span>
      </div>
      {!s.data.canDecide ? (
        <p className={styles.promoAwait} role="status">
          Solo el tutor del curso o la administración pueden decidir la promoción.
        </p>
      ) : null}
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
              : "Prueba con otro nombre o código."
          }
        />
      ) : (
        <>
          <ul className={styles.list} key={s.paged.page}>
            {s.paged.items.map((row, index) => (
              <CoursePromotionRow key={row.enrollmentId} row={row} index={index} state={s} />
            ))}
          </ul>
          {s.paged.pages > 1 && (
            <SchoolPagination
              variant="school"
              page={s.paged.page}
              pages={s.paged.pages}
              total={s.paged.total}
              onPage={s.setPage}
            />
          )}
        </>
      )}
    </section>
  );
}
