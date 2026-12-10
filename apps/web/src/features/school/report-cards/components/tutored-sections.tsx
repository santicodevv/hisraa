import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import type { FinalReviewState } from "../hooks/use-final-review";
import { PendingFinalPublications } from "./pending-final-publications";
import styles from "../../components/academic-workflow.module.css";

export function TutoredSections({ state: s }: { state: FinalReviewState }) {
  if (s.sections === null)
    return (
      <EmptyState
        variant="school"
        title="Las secciones no están disponibles"
        description="Actualiza la vista para volver a consultar tus secciones a cargo."
      />
    );
  if (!s.sections.length)
    return (
      <EmptyState
        variant="school"
        title="No tienes secciones a cargo"
        description="La revisión final corresponde al docente tutor asignado a cada sección y año escolar."
      />
    );
  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search aria-hidden="true" />
          <Input
            type="search"
            aria-label="Buscar mis secciones a cargo"
            placeholder="Buscar sección o año escolar"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
        <span className="text-school-small text-school-secondary" role="status">
          {s.sectionList.total} secciones
        </span>
      </div>
      {!s.sectionList.total ? (
        <EmptyState
          variant="school"
          title="Sin secciones coincidentes"
          description="Prueba otra sección o año escolar."
        />
      ) : (
        <div className={styles.cards}>
          {s.sectionList.rows.map((section) => (
            <article className={styles.card} key={section.sectionId}>
              <div>
                <h2 className="text-school-card font-semibold">{section.sectionLabel}</h2>
                <p className="text-school-small text-school-secondary mt-2">
                  {section.academicYearName}
                </p>
              </div>
              <Badge variant={section.canReview ? "success" : "secondary"}>
                {section.canReview ? "Lista para revisar" : "Publicaciones pendientes"}
              </Badge>
              <p className="text-school-small text-school-secondary">
                {section.blockedReason ??
                  (section.canReview
                    ? "Los cuatro períodos de todas las materias están publicados."
                    : `${section.missingPublicationsCount} publicaciones pendientes.`)}
              </p>
              {!section.canReview && (
                <PendingFinalPublications publications={section.pendingPublications} />
              )}
              <Link
                href={`/report-cards/${encodeURIComponent(section.sectionId)}`}
                className="ui-button text-school-button inline-flex min-h-11 items-center justify-between gap-2 font-semibold"
              >
                {section.canReview ? "Revisar finales" : "Consultar progreso"}
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </article>
          ))}
        </div>
      )}
      {s.sectionList.pages > 1 && (
        <SchoolPagination variant="school" {...s.sectionList} onPage={s.setPage} />
      )}
    </>
  );
}
