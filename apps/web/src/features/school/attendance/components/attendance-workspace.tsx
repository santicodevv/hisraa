"use client";

import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ProblemAlert } from "@/components/api/problem-alert";
import { useAttendanceWorkspace } from "../hooks/use-attendance-workspace";
import type { AttendanceWorkspaceData } from "../schemas/attendance-types";
import { AttendanceCourses } from "./attendance-courses";
import { AttendanceRoster } from "./attendance-roster";
import { AttendanceSummary } from "./attendance-summary";
import styles from "./attendance.module.css";

export function AttendanceWorkspace({ data }: { data: AttendanceWorkspaceData }) {
  const s = useAttendanceWorkspace(data);
  const detail = Boolean(data.teacherAssignmentId);
  return (
    <div className={styles.workspace} aria-busy={s.loading || s.saving}>
      <header className={styles.heading}>
        <div className="min-w-0 flex-1">
          {detail && (
            <Button
              variant="ghost"
              size="sm"
              className="mb-3 -ml-3"
              disabled={s.saving}
              onClick={s.backToCourses}
            >
              <ArrowLeft aria-hidden="true" />
              Mis cursos
            </Button>
          )}
          <h1 className="text-school-page">
            {detail ? (s.selectedCourse?.subjectName ?? "Pase de lista") : "Asistencia"}
          </h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            {detail
              ? s.selectedCourse
                ? `${s.selectedCourse.sectionLabel} · ${s.selectedCourse.academicYearName}`
                : "Consulta la asistencia de tu curso."
              : "Tus cursos, una lista por materia y día."}
          </p>
        </div>
        <div className={styles.headingActions}>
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
      </header>
      {s.problem && (
        <div className="space-y-3">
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
            title={
              s.problem
                ? "No se pudo verificar el acceso a Asistencia"
                : "Sin permiso para consultar asistencia"
            }
            description="Tu equipo de administración puede revisar el acceso de tu cuenta y el módulo del colegio."
          />
        </section>
      ) : s.courses === null ? (
        <section className={styles.surface}>
          <EmptyState
            variant="school"
            title="Los cursos no están disponibles"
            description="Vuelve a intentarlo para consultar tus asignaciones."
          />
        </section>
      ) : detail ? (
        !s.selectedCourse || !s.overview ? (
          <section className={styles.surface}>
            <EmptyState
              variant="school"
              title={s.problem ? "No se pudo cargar este curso" : "Curso no disponible"}
              description="Abre uno de tus cursos asignados para consultar o registrar su asistencia."
              action={
                <Button variant="outline" onClick={s.backToCourses}>
                  Volver a mis cursos
                </Button>
              }
            />
          </section>
        ) : (
          <>
            <p className="text-school-small text-school-secondary">
              Cada materia tiene su propia lista. Un estudiante sin marcar permanece pendiente.
            </p>
            <AttendanceRoster state={s} />
            <AttendanceSummary
              key={`${data.teacherAssignmentId}:${s.selectedDate}:${s.summaryVersion}`}
              teacherAssignmentId={s.selectedCourse.teacherAssignmentId}
              initialDate={s.selectedDate}
              today={s.today}
            />
          </>
        )
      ) : (
        <AttendanceCourses
          courses={s.filteredCourses}
          total={s.courses.length}
          query={s.courseSearchQuery}
          onQueryChange={s.setCourseSearchQuery}
          date={s.selectedDate}
          canRecord={data.canRecord}
        />
      )}
    </div>
  );
}
