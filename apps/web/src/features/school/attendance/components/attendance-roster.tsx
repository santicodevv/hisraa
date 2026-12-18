import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock,
  FileText,
  RotateCcw,
  Search,
} from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";
import type { AttendanceWorkspaceState } from "../hooks/use-attendance-workspace";
import type { AttendanceListFilter } from "../schemas/attendance-view";
import { AttendanceStudentRow } from "./attendance-student-row";
import styles from "./attendance.module.css";

const FILTER_OPTIONS: readonly { value: AttendanceListFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Sin marcar" },
  { value: "marked", label: "Marcados" },
];

function pageNumbers(page: number, pages: number): Array<number | "gap-start" | "gap-end"> {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const items: Array<number | "gap-start" | "gap-end"> = [1];
  const from = Math.max(2, page - 1);
  const to = Math.min(pages - 1, page + 1);
  if (from > 2) items.push("gap-start");
  for (let n = from; n <= to; n += 1) items.push(n);
  if (to < pages - 1) items.push("gap-end");
  items.push(pages);
  return items;
}

export function AttendanceRoster({ state: s }: { state: AttendanceWorkspaceState }) {
  const c = s.statusCounts;
  const hasActiveFilters = s.rosterSearchQuery.trim().length > 0 || s.rosterFilter !== "all";
  const summaryCards = [
    {
      key: "pending",
      tone: "pending",
      icon: <CalendarClock size={15} aria-hidden="true" />,
      label: "Sin marcar",
      value: c.pending,
    },
    {
      key: "Present",
      tone: "success",
      icon: <CircleCheck size={15} aria-hidden="true" />,
      label: "Presentes",
      value: c.Present,
    },
    {
      key: "Absent",
      tone: "error",
      icon: <CircleX size={15} aria-hidden="true" />,
      label: "Ausentes",
      value: c.Absent,
    },
    {
      key: "Late",
      tone: "warning",
      icon: <Clock size={15} aria-hidden="true" />,
      label: "Tardanzas",
      value: c.Late,
    },
    {
      key: "Excused",
      tone: "info",
      icon: <FileText size={15} aria-hidden="true" />,
      label: "Excusas",
      value: c.Excused,
    },
  ] as const;

  return (
    <section className={styles.rosterWrap} aria-label="Pase de lista">
      {s.roster.length > 0 && (
        <div className={styles.statsRow} aria-label="Conteo de asistencia del día">
          {summaryCards.map((card, index) => (
            <div
              key={card.key}
              className={styles.statCard}
              data-tone={card.tone}
              style={{ animationDelay: `${index * 25}ms` }}
            >
              {card.icon}
              <span>{card.label}:</span>
              <strong className="tabular-nums">{card.value}</strong>
            </div>
          ))}
        </div>
      )}

      {s.readonlyReason && (
        <p className={styles.readonly} role="status">
          {s.readonlyReason}
        </p>
      )}

      {!s.roster.length ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            icon={<ClipboardList className="size-8" />}
            title="Este curso aún no tiene estudiantes"
            description="La lista mostrará las matrículas activas de esta sección cuando estén disponibles."
          />
        </div>
      ) : (
        <>
          <div className={styles.rosterToolbar}>
            <div className={styles.courseSearch}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                aria-label="Buscar estudiantes"
                aria-controls="attendance-roster-results"
                placeholder="Buscar por nombre o matrícula…"
                value={s.rosterSearchQuery}
                onChange={(event) => s.setRosterSearchQuery(event.target.value)}
              />
            </div>

            <div className={styles.filterGroup} role="group" aria-label="Filtrar pase de lista">
              {FILTER_OPTIONS.map((option) => {
                const active = s.rosterFilter === option.value;
                const count =
                  option.value === "all"
                    ? c.total
                    : option.value === "pending"
                      ? c.pending
                      : c.marked;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    className={cn(styles.filterBtn, active && styles.filterBtnActive)}
                    onClick={() => s.setRosterFilter(option.value)}
                  >
                    <span>{option.label}</span>
                    <span className="tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>

            {s.data.canRecord && (
              <>
                <button
                  type="button"
                  className={styles.completeAllBtn}
                  disabled={!s.canEdit || !s.pendingCount}
                  onClick={s.completePending}
                  aria-describedby="attendance-complete-scope"
                >
                  <CircleCheck size={15} aria-hidden="true" />
                  Completar todos los pendientes{s.pendingCount ? ` (${s.pendingCount})` : ""}
                </button>
                <span id="attendance-complete-scope" className="sr-only">
                  Se marcan como presentes en todo el curso, incluidas otras páginas.
                </span>
              </>
            )}
          </div>

          <p className="sr-only" role="status" aria-live="polite">
            {s.roster.length - s.pendingCount} de {s.roster.length} estudiantes con estado ·{" "}
            {s.pendingCount} sin marcar
          </p>

          <div id="attendance-roster-results">
            {!s.rosterPagination.total ? (
              <div className={styles.emptySurface}>
                <EmptyState
                  variant="school"
                  icon={<Search className="size-8" />}
                  title="Sin estudiantes coincidentes"
                  description="Prueba otro nombre, código o identificador nacional. La búsqueda no descarta los cambios sin guardar."
                  action={
                    hasActiveFilters ? (
                      <button
                        type="button"
                        className={styles.secondaryAction}
                        onClick={() => {
                          s.setRosterSearchQuery("");
                          s.setRosterFilter("all");
                        }}
                      >
                        Ver toda la lista
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <ul
                key={`${s.rosterPagination.page}-${s.rosterFilter}`}
                className={styles.roster}
                aria-label="Estudiantes del curso"
              >
                {s.rosterPagination.rows.map((student, index) => (
                  <AttendanceStudentRow
                    key={student.enrollmentId}
                    state={s}
                    student={student}
                    index={s.rosterStartIndex + index}
                  />
                ))}
              </ul>
            )}
          </div>

          <footer className={styles.pager}>
            <span className="tabular-nums">
              {s.rosterPagination.total
                ? `Mostrando ${s.rosterStartIndex + 1}–${s.rosterStartIndex + s.rosterPagination.rows.length} de ${s.rosterPagination.total} estudiantes`
                : "Ningún estudiante coincide con la búsqueda"}
              {s.rosterPagination.pages > 1
                ? ` · Página ${s.rosterPagination.page} de ${s.rosterPagination.pages}`
                : ""}
            </span>
            {s.rosterPagination.pages > 1 && (
              <nav aria-label="Páginas de asistencia" className={styles.pagerNav}>
                <button
                  type="button"
                  className={styles.pagerStep}
                  disabled={s.rosterPagination.page <= 1}
                  onClick={() => s.setRosterPage(s.rosterPagination.page - 1)}
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  Anterior
                </button>
                {pageNumbers(s.rosterPagination.page, s.rosterPagination.pages).map((item) =>
                  typeof item === "number" ? (
                    <button
                      key={item}
                      type="button"
                      className={styles.pageNumber}
                      aria-current={item === s.rosterPagination.page ? "page" : undefined}
                      aria-label={`Página ${item}`}
                      onClick={() => s.setRosterPage(item)}
                    >
                      {item}
                    </button>
                  ) : (
                    <span key={item} className={styles.pageGap} aria-hidden="true">
                      …
                    </span>
                  ),
                )}
                <button
                  type="button"
                  className={styles.pagerStep}
                  disabled={s.rosterPagination.page >= s.rosterPagination.pages}
                  onClick={() => s.setRosterPage(s.rosterPagination.page + 1)}
                >
                  Siguiente
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </nav>
            )}
          </footer>

          {s.data.canRecord && (
            <div className={styles.saveBar} data-dirty={s.dirtyCount > 0 || undefined}>
              <div className={styles.saveBarText}>
                <p className={styles.footerStrong}>
                  Los cambios de todas las páginas se guardan juntos.
                </p>
                <p className={styles.footerSub}>
                  Las asistencias guardadas no se pueden modificar; puedes completar después los
                  pendientes.
                </p>
              </div>
              <div className={styles.footerActions}>
                {s.dirtyCount > 0 && (
                  <button
                    type="button"
                    className={styles.discardBtn}
                    disabled={!s.canEdit}
                    onClick={s.discardDrafts}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    Descartar
                  </button>
                )}
                <button
                  type="button"
                  className={styles.primaryAction}
                  disabled={!s.canEdit || !s.dirtyCount}
                  onClick={() => void s.save()}
                >
                  <Check size={15} aria-hidden="true" />
                  {s.saving
                    ? "Guardando…"
                    : `Guardar todos los cambios${s.dirtyCount ? ` (${s.dirtyCount})` : ""}`}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
