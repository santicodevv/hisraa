import { ArrowLeft, ArrowRight, Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentIcon } from "../../students/components/student-icon";
import {
  ADMISSION_STATUS_FILTER_OPTIONS,
  type AdmissionStatusFilter,
} from "../schemas/admission-schemas";
import type { AdmissionsWorkspaceState } from "../hooks/use-admissions-workspace";
import { AdmissionRow } from "./admission-row";
import styles from "./admissions.module.css";

function getPageWindow(
  current: number,
  totalPages: number,
): (number | "ellipsis-left" | "ellipsis-right")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const items: (number | "ellipsis-left" | "ellipsis-right")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) items.push("ellipsis-left");
  for (let p = start; p <= end; p += 1) items.push(p);
  if (end < totalPages - 1) items.push("ellipsis-right");
  items.push(totalPages);
  return items;
}

export function AdmissionList({ state: s }: { state: AdmissionsWorkspaceState }) {
  const { rows, page, pages, total } = s.paged;
  const start = total === 0 ? 0 : (page - 1) * 10 + 1;
  const end = total === 0 ? 0 : Math.min(total, start + rows.length - 1);
  const rangeLabel =
    total === 1 ? "Mostrando 1 solicitud" : `Mostrando ${start}–${end} de ${total} solicitudes`;

  return (
    <section className={styles.directoryView} aria-label="Solicitudes de inscripción">
      <div className={styles.toolbar}>
        <div className={styles.searchField}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar solicitudes"
            placeholder="Buscar por estudiante o tutor…"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
            className={styles.searchInput}
          />
        </div>

        <fieldset className={styles.filterGroup}>
          <legend className="sr-only">Filtrar por estado</legend>
          {ADMISSION_STATUS_FILTER_OPTIONS.map((option) => {
            const active = s.statusFilter === option.value;
            const count = s.counts[option.value as AdmissionStatusFilter];
            return (
              <label key={option.value} className={styles.filterOption} data-active={active}>
                <input
                  type="radio"
                  name="admission-status"
                  value={option.value}
                  checked={active}
                  onChange={() => s.setStatusFilter(option.value)}
                  className="sr-only"
                />
                <span>
                  {option.label} ({count})
                </span>
              </label>
            );
          })}
        </fieldset>
      </div>

      {!total ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up flex-1"
            icon={<StudentIcon name="empty-students" />}
            title={
              s.admissions.length ? "Sin solicitudes coincidentes" : "Todavía no hay solicitudes"
            }
            description={
              s.admissions.length
                ? "Prueba otro estado o cambia la búsqueda."
                : "Registra la primera solicitud de un estudiante nuevo."
            }
            action={
              s.canManage && !s.admissions.length ? (
                <button type="button" className={styles.primaryAction} onClick={s.openCreate}>
                  <Plus size={16} aria-hidden="true" />
                  Nueva solicitud
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <ul className={styles.cardList}>
          {rows.map((item, index) => (
            <AdmissionRow
              key={item.id}
              item={item}
              docs={s.progressFor(item)}
              index={index}
              canManage={s.canManage}
              isPending={s.isPending}
              onEdit={() => s.openEdit(item)}
              onAccept={() => s.openAccept(item)}
              onReject={() => s.openReject(item)}
            />
          ))}
        </ul>
      )}

      {total > 0 && (
        <footer className={styles.pager}>
          <span className={styles.pagerSummary}>{rangeLabel}</span>
          {pages > 1 && (
            <nav aria-label="Páginas de solicitudes" className={styles.pagerNav}>
              <button
                type="button"
                className={styles.pagerArrow}
                disabled={page <= 1}
                onClick={() => s.setPage(page - 1)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                Anterior
              </button>
              <div className={styles.pagerNumbers}>
                {getPageWindow(page, pages).map((entry) =>
                  typeof entry === "number" ? (
                    <button
                      key={entry}
                      type="button"
                      className={styles.pagerNumber}
                      aria-current={entry === page ? "page" : undefined}
                      aria-label={`Página ${entry}`}
                      onClick={() => s.setPage(entry)}
                    >
                      {entry}
                    </button>
                  ) : (
                    <span key={entry} className={styles.pagerEllipsis} aria-hidden="true">
                      …
                    </span>
                  ),
                )}
              </div>
              <button
                type="button"
                className={styles.pagerArrow}
                disabled={page >= pages}
                onClick={() => s.setPage(page + 1)}
              >
                Siguiente
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </nav>
          )}
        </footer>
      )}
    </section>
  );
}
