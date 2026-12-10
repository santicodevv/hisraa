import { Check, ClipboardList, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import type { AttendanceWorkspaceState } from "../hooks/use-attendance-workspace";
import { SchoolPagination } from "../../components/school-pagination";
import { AttendanceStudentRow } from "./attendance-student-row";
import styles from "./attendance.module.css";

function SaveAttendanceButton({ state: s }: { state: AttendanceWorkspaceState }) {
  return (
    <Button size="sm" disabled={!s.canEdit || !s.dirtyCount} onClick={() => void s.save()}>
      <Check aria-hidden="true" />
      {s.saving
        ? "Guardando…"
        : `Guardar todos los cambios${s.dirtyCount ? ` (${s.dirtyCount})` : ""}`}
    </Button>
  );
}

export function AttendanceRoster({ state: s }: { state: AttendanceWorkspaceState }) {
  return (
    <section className={styles.surface} aria-labelledby="attendance-roster-title">
      <header className={styles.rosterHeading}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="attendance-roster-title" className="text-school-card font-semibold">
              Pase de lista
            </h2>
            {s.dirtyCount > 0 && (
              <Badge variant="warning">
                {s.dirtyCount} {s.dirtyCount === 1 ? "cambio sin guardar" : "cambios sin guardar"}
              </Badge>
            )}
          </div>
          <p
            className="text-school-small text-school-secondary mt-1.5"
            role="status"
            aria-live="polite"
          >
            {s.roster.length - s.pendingCount} de {s.roster.length} estudiantes con estado ·{" "}
            {s.pendingCount} sin marcar
          </p>
        </div>
        {s.data.canRecord && s.roster.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!s.canEdit || !s.pendingCount}
                onClick={s.completePending}
                aria-describedby="attendance-complete-scope"
              >
                Completar todos los pendientes
              </Button>
              <SaveAttendanceButton state={s} />
            </div>
            <p id="attendance-complete-scope" className="text-school-label text-school-secondary">
              Se marcan como presentes en todo el curso, incluidas otras páginas.
            </p>
          </div>
        )}
      </header>
      {s.readonlyReason && (
        <p className={styles.readonly} role="status">
          {s.readonlyReason}
        </p>
      )}
      {!s.roster.length ? (
        <EmptyState
          variant="school"
          icon={<ClipboardList className="size-8" />}
          title="Este curso aún no tiene estudiantes"
          description="La lista mostrará las matrículas activas de esta sección cuando estén disponibles."
        />
      ) : (
        <>
          <div className={styles.rosterToolbar}>
            <div className="flex flex-wrap items-center gap-3">
              <div className={styles.courseSearch}>
                <Search aria-hidden="true" />
                <Input
                  type="search"
                  aria-label="Buscar estudiantes"
                  aria-controls="attendance-roster-results"
                  placeholder="Buscar nombre, código o identificador nacional"
                  value={s.rosterSearchQuery}
                  onChange={(event) => s.setRosterSearchQuery(event.target.value)}
                />
              </div>
              {s.rosterSearchQuery && (
                <Button variant="outline" size="sm" onClick={() => s.setRosterSearchQuery("")}>
                  Limpiar búsqueda
                </Button>
              )}
            </div>
            <p className="text-school-small text-school-secondary" role="status" aria-live="polite">
              {s.rosterPagination.total
                ? `Mostrando ${s.rosterStartIndex + 1}–${s.rosterStartIndex + s.rosterPagination.rows.length} de ${s.rosterPagination.total} estudiantes`
                : "Ningún estudiante coincide con la búsqueda"}
              {s.rosterSearchQuery.trim() ? ` · ${s.roster.length} en el curso` : ""}
            </p>
          </div>
          <div id="attendance-roster-results">
            {!s.rosterPagination.total ? (
              <EmptyState
                variant="school"
                icon={<Search className="size-8" />}
                title="Sin estudiantes coincidentes"
                description="Prueba otro nombre, código o identificador nacional. La búsqueda no descarta los cambios sin guardar."
                action={
                  <Button variant="outline" onClick={() => s.setRosterSearchQuery("")}>
                    Ver toda la lista
                  </Button>
                }
              />
            ) : (
              <>
                <div className={styles.rosterColumns} aria-hidden="true">
                  <span>Estudiante</span>
                  <span>Asistencia</span>
                </div>
                <ul
                  key={s.rosterPagination.page}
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
              </>
            )}
          </div>
          {s.rosterPagination.pages > 1 && (
            <SchoolPagination variant="school" {...s.rosterPagination} onPage={s.setRosterPage} />
          )}
          {s.data.canRecord && (
            <div className={styles.rosterFooter}>
              <div className="min-w-0">
                <p className="text-school-small font-medium">
                  Los cambios de todas las páginas se guardan juntos.
                </p>
                <p className="text-school-label text-school-secondary mt-1">
                  Las asistencias guardadas no se pueden modificar; puedes completar después los
                  pendientes.
                </p>
              </div>
              <SaveAttendanceButton state={s} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
