"use client";
import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { GRADING_PERIODS } from "../schemas/grading-types";
import {
  useTeacherGrading,
  type TeacherGradingData,
  type TeacherGradingOptions,
} from "../hooks/use-teacher-grading";
import { TeacherGradebook } from "./teacher-gradebook";
import { GradingActions } from "./grading-actions";
import styles from "./grading-notebook.module.css";

export interface GradingPanelProps extends TeacherGradingOptions {
  data: TeacherGradingData;
  /** Selector de materia u otros controles que se muestran antes de las acciones. */
  leading?: ReactNode;
}

export function GradingPanel({ data, leading, periodHref, onDirtyChange }: GradingPanelProps) {
  const s = useTeacherGrading(data, { periodHref, onDirtyChange });
  const publication = s.workspace?.periodPublications.find((item) => item.periodCode === s.period);
  if (!data.canRead)
    return (
      <EmptyState
        variant="school"
        title="Sin acceso a Calificaciones"
        description="Tu cuenta necesita acceso al módulo y una carga docente activa."
      />
    );
  return (
    <div className={styles.workspace} aria-busy={s.busy}>
      <div className={styles.heading}>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          {leading}
          {s.workspace && (
            <span className="text-school-small text-school-secondary">
              {!leading && `${s.workspace.selectedSubjectName} · `}
              {s.workspace.selectedSectionLabel} · {s.workspace.selectedAcademicYearName}
            </span>
          )}
        </div>
        <Button variant="outline" disabled={s.busy} onClick={() => void s.refresh()}>
          <RefreshCw aria-hidden="true" />
          {s.busy ? "Actualizando…" : "Actualizar"}
        </Button>
      </div>
      {s.problem && (
        <div className="animate-fade-in-up">
          <ProblemAlert problem={s.problem} />
        </div>
      )}
      {s.busy && !s.workspace ? (
        <div role="status" aria-label="Cargando calificaciones" className="space-y-3">
          <Skeleton className="h-12" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="animate-fade-in-up space-y-4">
          <div className={styles.heading}>
            <SegmentedControl
              name="grading-period"
              label="Período de calificación"
              value={s.period}
              onValueChange={(value) => void s.changePeriod(value)}
              disabled={s.busy}
              options={GRADING_PERIODS.map((value) => ({ value, label: value }))}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={publication?.isPublished ? "success" : "secondary"}>
                {publication?.isPublished
                  ? `${s.period} publicado · v${publication.versionNumber}`
                  : `${s.period} sin publicar`}
              </Badge>
              {s.workspace?.canReopen && (
                <Button variant="outline" disabled={s.busy} onClick={s.openCorrection}>
                  Corregir período
                </Button>
              )}
              {s.workspace && !publication?.isPublished && (
                <Button
                  disabled={!s.workspace.canPublish || s.busy || !!s.dirtyCount}
                  onClick={s.openPublish}
                >
                  Publicar {s.period}
                </Button>
              )}
            </div>
          </div>
          {s.workspace?.activePolicy && (
            <p className={styles.metadata}>
              Política: {s.workspace.activePolicy.name} · v{s.workspace.activePolicy.versionNumber}{" "}
              · Mínima aprobatoria: {s.workspace.activePolicy.minPassingScore}
            </p>
          )}
          {s.dirtyCount > 0 && (
            <p className={styles.notice} role="status">
              Tienes {s.dirtyCount} cambios sin guardar. Guarda los borradores antes de publicar o
              cambiar de período.
            </p>
          )}
          <TeacherGradebook state={s} />
          <GradingActions state={s} />
        </div>
      )}
    </div>
  );
}
