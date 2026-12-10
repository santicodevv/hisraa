import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolPagination } from "../../components/school-pagination";
import type { TeacherGradingState } from "../hooks/use-teacher-grading";
import { GradingStudentEditor } from "./grading-student-editor";
import styles from "./grading-notebook.module.css";

export function TeacherGradebook({ state: s }: { state: TeacherGradingState }) {
  if (!s.workspace)
    return (
      <EmptyState
        variant="school"
        title="No se pudo cargar esta materia"
        description="Vuelve a tus materias asignadas o actualiza la vista."
      />
    );
  if (!s.contextReady)
    return (
      <p className={styles.notice} role="status">
        Cargando las calificaciones de {s.period}…
      </p>
    );
  return (
    <section className={styles.surface} aria-label={`Calificaciones de ${s.period}`}>
      {s.workspace.blockedReason && (
        <p className={styles.notice} role="status">
          {s.workspace.blockedReason}
        </p>
      )}
      <div className={styles.notebook}>
        <div className={styles.directory}>
          <div className={styles.directoryHeader}>
            <h2 className="text-school-button font-semibold">Estudiantes</h2>
            <div className={styles.search}>
              <Search aria-hidden="true" />
              <Input
                type="search"
                aria-label="Buscar estudiantes para calificar"
                placeholder="Nombre o código"
                value={s.query}
                onChange={(event) => s.setQuery(event.target.value)}
              />
            </div>
            <p className="text-school-small text-school-secondary" role="status">
              {s.rowList.total} de {s.rows.length} estudiantes
            </p>
          </div>
          <ul className={styles.studentList} aria-label="Estudiantes de la materia">
            {s.rowList.rows.map((row) => (
              <li key={row.enrollmentId}>
                <button
                  type="button"
                  className={styles.studentButton}
                  disabled={row.ownershipBlocked}
                  aria-current={s.student?.enrollmentId === row.enrollmentId ? "true" : undefined}
                  aria-controls="grading-student-editor"
                  onClick={() => s.selectStudent(row.enrollmentId)}
                >
                  <span>
                    <strong>{row.studentFullName}</strong>
                    <small>
                      {row.studentCode} ·{" "}
                      {row.ownershipBlocked
                        ? "Sin acceso"
                        : row.isDirty
                          ? "Sin guardar"
                          : row.isLocked
                            ? "Publicada"
                            : row.numericScore !== null
                              ? "Guardada"
                              : "Sin registrar"}
                    </small>
                  </span>
                  {!row.ownershipBlocked && (
                    <span className={styles.studentScore}>{row.scoreInput || "—"}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {s.rowList.pages > 1 && (
            <SchoolPagination variant="school" {...s.rowList} onPage={s.setPage} />
          )}
        </div>
        {s.student ? (
          <GradingStudentEditor state={s} />
        ) : (
          <div id="grading-student-editor" className={styles.editor}>
            <EmptyState
              variant="school"
              title={s.query ? "Sin estudiantes coincidentes" : "Sin estudiantes disponibles"}
              description={
                s.query
                  ? "Prueba otro nombre o código. Tus borradores se conservan."
                  : "Se mostrarán las matrículas de tu materia a las que tengas acceso."
              }
            />
            {s.query && (
              <Button variant="outline" onClick={() => s.setQuery("")}>
                Limpiar búsqueda
              </Button>
            )}
          </div>
        )}
      </div>
      {s.workspace.canRecord && (
        <div className={styles.footer}>
          <p className="text-school-small text-school-secondary">
            Se guardan los cambios de todas las páginas, incluidos los estudiantes ocultos por la
            búsqueda. Guardar no publica el período.
          </p>
          <Button
            disabled={!s.canEdit || !s.workspace.activePolicy || !s.dirtyCount}
            onClick={() => void s.save()}
          >
            {s.busy ? "Guardando…" : `Guardar todos los borradores (${s.dirtyCount})`}
          </Button>
        </div>
      )}
    </section>
  );
}
