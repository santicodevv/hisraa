"use client";

import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ProblemAlert } from "@/components/api/problem-alert";
import { useAttendanceWorkspace } from "../hooks/use-attendance-workspace";
import type { AttendanceWorkspaceData } from "../schemas/attendance-types";
import { ATTENDANCE_VIEWS } from "../schemas/attendance-view";
import { AttendanceRoster } from "./attendance-roster";
import { AttendanceSummary } from "./attendance-summary";
import styles from "./attendance.module.css";

export interface AttendancePanelProps {
  data: AttendanceWorkspaceData;
  /** Selector de materia u otros controles que se muestran antes de la fecha. */
  leading?: ReactNode;
  onDirtyChange?: (dirty: boolean) => void;
}

export function AttendancePanel({ data, leading, onDirtyChange }: AttendancePanelProps) {
  const s = useAttendanceWorkspace(data, onDirtyChange);
  return (
    <div className={styles.workspace} aria-busy={s.loading || s.saving}>
      <div className={styles.toolbar}>
        {leading}
        <SegmentedControl
          name="attendance-view"
          label="Vista de asistencia"
          value={s.view}
          onValueChange={s.changeView}
          options={ATTENDANCE_VIEWS}
        />
        {data.canRead && (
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
        <Button variant="outline" disabled={s.loading || s.saving} onClick={s.refresh}>
          <RefreshCw aria-hidden="true" />
          {s.loading ? "Actualizando…" : "Actualizar"}
        </Button>
      </div>
      {s.problem && (
        <div className="animate-fade-in-up space-y-3">
          <ProblemAlert problem={s.problem} />
          <Button variant="outline" disabled={s.loading || s.saving} onClick={s.refresh}>
            Reintentar
          </Button>
        </div>
      )}
      {s.loading ? (
        <div className={styles.loading} role="status" aria-label="Cargando asistencia">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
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
        <div key={s.view} className="animate-fade-in-up">
          {s.view === "roll-call" ? (
            <div className="space-y-4">
              <p className="text-school-small text-school-secondary">
                Cada materia tiene su propia lista. Un estudiante sin marcar permanece pendiente.
              </p>
              <AttendanceRoster state={s} />
            </div>
          ) : (
            <AttendanceSummary
              key={`${s.selectedCourse.teacherAssignmentId}:${s.selectedDate}:${s.summaryVersion}`}
              teacherAssignmentId={s.selectedCourse.teacherAssignmentId}
              initialDate={s.selectedDate}
              today={s.today}
            />
          )}
        </div>
      )}
    </div>
  );
}
