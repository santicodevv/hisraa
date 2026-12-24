import type { KeyboardEvent } from "react";
import { Lock, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";
import type { TeacherGradingState } from "../hooks/use-teacher-grading";
import { GRADING_PERIODS } from "../schemas/grading-types";
import {
  GRADE_ROW_STATE_LABELS,
  GRADING_FILTERS,
  GRADING_FILTER_LABELS,
  gradeOutcome,
  gradeRowState,
} from "../schemas/grading-view";
import { GradingPagination } from "./grading-pagination";
import styles from "./grading-notebook.module.css";

/** Enter y las flechas verticales mueven el foco a la nota del estudiante vecino. */
function moveFocus(event: KeyboardEvent<HTMLInputElement>) {
  const step =
    event.key === "ArrowDown" || (event.key === "Enter" && !event.shiftKey)
      ? 1
      : event.key === "ArrowUp" || (event.key === "Enter" && event.shiftKey)
        ? -1
        : 0;
  if (!step) return;
  event.preventDefault();
  const inputs = Array.from(
    event.currentTarget
      .closest("ul")
      ?.querySelectorAll<HTMLInputElement>("input[data-grade-input]:not(:disabled)") ?? [],
  );
  const next = inputs[inputs.indexOf(event.currentTarget) + step];
  next?.focus();
  next?.select();
}

function formatScore(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : String(value);
}

export function TeacherGradebook({ state: s }: { state: TeacherGradingState }) {
  if (!s.workspace)
    return (
      <div className={styles.emptySurface}>
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          title="No se pudo cargar esta materia"
          description="Actualiza la vista o elige otra materia."
        />
      </div>
    );
  if (!s.contextReady)
    return (
      <p className={styles.notice} role="status">
        Cargando las calificaciones de {s.period}…
      </p>
    );
  const editable = s.canEdit && Boolean(s.workspace.activePolicy);
  // Una clase técnica mezcla secciones: solo entonces se muestra la columna.
  const showSection = s.rows.some((row) => row.sectionCode);
  return (
    <section className={styles.sheet} aria-label={`Calificaciones de ${s.period}`}>
      {s.workspace.blockedReason && (
        <p className={styles.blockedNotice} role="status">
          <Lock size={14} aria-hidden="true" />
          <span>{s.workspace.blockedReason}</span>
        </p>
      )}

      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            aria-label="Buscar estudiantes para calificar"
            placeholder="Buscar por nombre o código…"
            value={s.query}
            onChange={(event) => s.setQuery(event.target.value)}
          />
        </div>
        <div className={styles.filterGroup} role="group" aria-label="Filtrar estudiantes">
          {GRADING_FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              aria-pressed={s.filter === filter}
              className={cn(styles.filterBtn, s.filter === filter && styles.filterBtnActive)}
              data-tone={filter}
              onClick={() => s.setFilter(filter)}
            >
              {GRADING_FILTER_LABELS[filter]}
              <span className={styles.filterCount}>{s.summary.counts[filter]}</span>
            </button>
          ))}
        </div>
      </div>

      {s.rowList.total === 0 ? (
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            title={
              s.rows.length === 0 ? "Sin estudiantes disponibles" : "Ningún estudiante coincide"
            }
            description={
              s.rows.length === 0
                ? "Se mostrarán las matrículas de tu materia a las que tengas acceso."
                : "Prueba otro nombre, código o filtro. Tus borradores se conservan."
            }
            action={
              s.rows.length > 0 ? (
                <button
                  type="button"
                  className={styles.secondaryAction}
                  onClick={() => {
                    s.setQuery("");
                    s.setFilter("all");
                  }}
                >
                  Ver todos
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div
          className={styles.grid}
          role="table"
          aria-label="Planilla de calificaciones"
          data-section={showSection || undefined}
        >
          <div className={styles.gridHead} role="row">
            <span role="columnheader">Estudiante</span>
            {showSection && (
              <span role="columnheader" className={styles.sectionCol}>
                Sección
              </span>
            )}
            {GRADING_PERIODS.map((period) => (
              <span
                key={period}
                role="columnheader"
                className={styles.periodCol}
                data-current={period === s.period || undefined}
              >
                {period}
              </span>
            ))}
            <span role="columnheader" className={styles.periodCol}>
              Final
            </span>
            <span role="columnheader" className={styles.stateCol}>
              Estado
            </span>
          </div>
          <ul className={styles.rows} key={`${s.rowList.page}-${s.filter}`} role="rowgroup">
            {s.rowList.rows.map((row, index) => {
              const state = gradeRowState(row);
              const outcome = row.ownershipBlocked
                ? null
                : gradeOutcome(row.scoreInput, s.minPassing);
              return (
                <li
                  key={row.enrollmentId}
                  role="row"
                  className={styles.row}
                  data-state={state}
                  style={{ animationDelay: `${Math.min(index, 9) * 22}ms` }}
                >
                  <span className={styles.studentCell} role="cell">
                    <strong>{row.studentFullName}</strong>
                    <small className="tabular-nums">{row.studentCode}</small>
                  </span>
                  {showSection && (
                    <span role="cell" className={styles.sectionCol} data-label="Sección">
                      {row.sectionCode}
                    </span>
                  )}
                  {GRADING_PERIODS.map((period) =>
                    period === s.period ? (
                      <span
                        key={period}
                        role="cell"
                        className={styles.periodCol}
                        data-current="true"
                        data-label={period}
                      >
                        {row.ownershipBlocked ? (
                          <span className={styles.blockedScore}>
                            <Lock size={12} aria-hidden="true" />
                          </span>
                        ) : (
                          <input
                            data-grade-input
                            className={styles.scoreInput}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={100}
                            step="0.01"
                            placeholder="—"
                            aria-label={`Calificación de ${s.period} de ${row.studentFullName}`}
                            aria-invalid={state === "invalid" || undefined}
                            data-outcome={outcome ?? undefined}
                            data-dirty={row.isDirty || undefined}
                            value={row.scoreInput}
                            disabled={!editable || row.isLocked}
                            onChange={(event) => s.setScore(row.enrollmentId, event.target.value)}
                            onFocus={(event) => event.currentTarget.select()}
                            onKeyDown={moveFocus}
                          />
                        )}
                      </span>
                    ) : (
                      <span
                        key={period}
                        role="cell"
                        className={styles.periodCol}
                        data-label={period}
                      >
                        <span className={styles.savedScore}>
                          {row.ownershipBlocked ? "—" : formatScore(row.periodScores[period])}
                        </span>
                      </span>
                    ),
                  )}
                  <span role="cell" className={styles.periodCol} data-label="Final">
                    <span className={styles.finalScore}>
                      {row.ownershipBlocked ? "—" : formatScore(row.finalScore)}
                    </span>
                  </span>
                  <span role="cell" className={styles.stateCol}>
                    <span className={styles.statePill} data-tone={state}>
                      {state === "published" && <Lock size={11} aria-hidden="true" />}
                      {GRADE_ROW_STATE_LABELS[state]}
                    </span>
                    {outcome && !row.ownershipBlocked && (
                      <span className={styles.outcome} data-outcome={outcome}>
                        {outcome === "pass" ? "Aprueba" : "Reprueba"}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <GradingPagination page={s.rowList} onPage={s.setPage} />
    </section>
  );
}
