"use client";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { GRADING_PERIODS } from "../schemas/grading-types";
import { useTeacherGrading, type TeacherGradingData } from "../hooks/use-teacher-grading";
import { GradingCourses } from "./grading-courses";
import { TeacherGradebook } from "./teacher-gradebook";
import { GradingActions } from "./grading-actions";
import styles from "./grading-notebook.module.css";

export function TeacherGradingWorkspace({ data }: { data: TeacherGradingData }) {
  const s = useTeacherGrading(data);
  const detail = Boolean(data.assignmentId);
  const publication = s.workspace?.periodPublications.find((item) => item.periodCode === s.period);
  return (
    <div className={styles.workspace} aria-busy={s.busy}>
      <header className={styles.heading}>
        <div className="min-w-0 flex-1">
          {detail && (
            <Button
              variant="ghost"
              size="sm"
              className="mb-3 -ml-3"
              disabled={s.busy}
              onClick={s.back}
            >
              <ArrowLeft aria-hidden="true" />
              Mis materias
            </Button>
          )}
          <h1 className="text-school-page">
            {detail ? (s.workspace?.selectedSubjectName ?? "Calificaciones") : "Calificaciones"}
          </h1>
          <p className="text-school-body text-school-secondary mt-1.5">
            {detail
              ? `${s.workspace?.selectedSectionLabel ?? "Materia asignada"} · ${s.workspace?.selectedAcademicYearName ?? ""}`
              : "Tus materias, un período a la vez."}
          </p>
        </div>
        <Button variant="outline" disabled={s.busy} onClick={() => void s.refresh()}>
          <RefreshCw aria-hidden="true" />
          {s.busy ? "Actualizando…" : "Actualizar"}
        </Button>
      </header>
      {s.problem && <ProblemAlert problem={s.problem} />}
      {!data.canRead ? (
        <EmptyState
          variant="school"
          title="Sin acceso a Calificaciones"
          description="Tu cuenta necesita acceso al módulo y una carga docente activa."
        />
      ) : !detail ? (
        <GradingCourses state={s} />
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}
