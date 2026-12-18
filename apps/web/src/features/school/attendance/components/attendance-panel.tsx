"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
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
  onDirtyChange?: (dirty: boolean) => void;
}

export function AttendancePanel({ data, leading, onDirtyChange }: AttendancePanelProps) {
  const s = useAttendanceWorkspace(data, onDirtyChange);
  const isToday = s.selectedDate === s.today;
  const canStepNext = s.selectedDate < s.today;
  return (
    <div className={styles.workspace} aria-busy={s.loading || s.saving}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          {leading}
          {data.canRead && (
            <div className={styles.dateNav}>
              <button
                type="button"
                className={styles.dateStepBtn}
                aria-label="Día anterior"
                disabled={s.loading || s.saving}
                onClick={() => s.stepDate(-1)}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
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
              <button
                type="button"
                className={styles.dateStepBtn}
                aria-label="Día siguiente"
                disabled={s.loading || s.saving || !canStepNext}
                onClick={() => s.stepDate(1)}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              {!isToday && (
                <button
                  type="button"
                  className={styles.todayBtn}
                  disabled={s.loading || s.saving}
                  onClick={s.goToToday}
                >
                  Hoy
                </button>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          className={styles.secondaryAction}
          disabled={s.loading || s.saving}
          onClick={s.refresh}
        >
          <RefreshCw size={15} className={s.loading ? styles.spin : undefined} aria-hidden="true" />
          {s.loading ? "Actualizando…" : "Actualizar"}
        </button>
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
