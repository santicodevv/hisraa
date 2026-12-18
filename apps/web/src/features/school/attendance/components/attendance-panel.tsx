"use client";

import type { ReactNode } from "react";
import { Check, RefreshCw } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ProblemAlert } from "@/components/api/problem-alert";
import { useAttendanceWorkspace } from "../hooks/use-attendance-workspace";
import type { AttendanceWorkspaceData } from "../schemas/attendance-types";
import { AttendanceRoster } from "./attendance-roster";
import styles from "./attendance.module.css";

export interface AttendancePanelProps {
  data: AttendanceWorkspaceData;
  /** Selector de materia u otros controles que se muestran antes de la fecha. */
  leading?: ReactNode;
  /** Oculta el selector de fecha interno cuando ya se renderiza en el encabezado del curso. */
  showDatePicker?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

export function AttendancePanel({
  data,
  leading,
  showDatePicker = true,
  onDirtyChange,
}: AttendancePanelProps) {
  const s = useAttendanceWorkspace(data, onDirtyChange);
  return (
    <div className={styles.workspace} aria-busy={s.loading || s.saving}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          {leading}
          {showDatePicker && data.canRead && (
            <div className={styles.date}>
              <DatePicker
                aria-label="Fecha de asistencia"
                value={s.selectedDate}
                max={s.today}
                allowClear={false}
                disabled={s.saving}
                onValueChange={s.changeDate}
              />
            </div>
          )}
        </div>
        <div className={styles.toolbarRight}>
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={s.loading || s.saving}
            onClick={s.refresh}
          >
            <RefreshCw
              size={15}
              className={s.loading ? styles.spin : undefined}
              aria-hidden="true"
            />
            {s.loading ? "Actualizando…" : "Actualizar"}
          </button>
          {data.canRecord && s.overview && s.roster.length > 0 && (
            <>
              <button
                type="button"
                className={styles.primaryAction}
                disabled={!s.canEdit || !s.dirtyCount}
                aria-describedby="attendance-save-scope"
                onClick={() => void s.save()}
              >
                <Check size={15} aria-hidden="true" />
                {s.saving
                  ? "Guardando…"
                  : `Guardar todos los cambios${s.dirtyCount ? ` (${s.dirtyCount})` : ""}`}
              </button>
              <span id="attendance-save-scope" className="sr-only">
                Los cambios de todas las páginas se guardan juntos. Las asistencias guardadas no se
                pueden modificar; puedes completar después los pendientes.
              </span>
            </>
          )}
        </div>
      </div>

      {s.problem && (
        <div className="animate-fade-in-up space-y-3">
          <ProblemAlert problem={s.problem} />
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={s.loading || s.saving}
            onClick={s.refresh}
          >
            Reintentar
          </button>
        </div>
      )}

      {s.loading ? (
        <div className={styles.loading} role="status" aria-label="Cargando asistencia">
          <Skeleton className="h-14 rounded-[10px]" />
          <Skeleton className="h-24 rounded-[12px]" />
          <Skeleton className="h-24 rounded-[12px]" />
        </div>
      ) : !data.canRead ? (
        <section className={styles.surface}>
          <EmptyState
            variant="school"
            title="Sin permiso para consultar asistencia"
            description="Tu equipo de administración puede revisar el acceso de tu cuenta y el módulo del colegio."
          />
        </section>
      ) : !s.overview ? (
        <section className={styles.surface}>
          <EmptyState
            variant="school"
            title={s.problem ? "No se pudo cargar esta lista" : "Lista no disponible"}
            description="Vuelve a intentarlo para consultar la asistencia de esta materia."
          />
        </section>
      ) : (
        <div className="animate-fade-in-up">
          <AttendanceRoster state={s} />
        </div>
      )}
    </div>
  );
}
