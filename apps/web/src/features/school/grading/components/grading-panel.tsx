"use client";
import type { CSSProperties, ReactNode } from "react";
import { Check, CircleCheck, Info, Lock, RefreshCw, Send, Undo2 } from "lucide-react";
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

export function GradingPanel({ data, leading, onDirtyChange }: GradingPanelProps) {
  const s = useTeacherGrading(data, { onDirtyChange });
  const publication = s.workspace?.periodPublications.find((item) => item.periodCode === s.period);
  if (!data.canRead)
    return (
      <div className={styles.emptySurface}>
        <EmptyState
          variant="school"
          title="Sin acceso a Calificaciones"
          description="Tu cuenta necesita acceso al módulo y una carga docente activa."
        />
      </div>
    );
  const policy = s.workspace?.activePolicy;
  return (
    <div className={styles.workspace} aria-busy={s.busy}>
      <div className={styles.topBar}>
        <div className={styles.topBarLeft}>{leading}</div>

        <div className={styles.topBarRight}>
          <button
            type="button"
            className={styles.iconAction}
            disabled={s.busy}
            aria-label={s.busy ? "Actualizando" : "Actualizar calificaciones"}
            title="Actualizar"
            onClick={() => void s.refresh()}
          >
            <RefreshCw size={15} className={s.busy ? styles.spin : undefined} aria-hidden="true" />
          </button>
          {s.workspace && !publication?.isPublished && (
            <button
              type="button"
              className={styles.publishAction}
              disabled={!s.workspace.canPublish || s.busy || !!s.dirtyCount}
              title={
                s.dirtyCount
                  ? "Guarda los cambios antes de publicar"
                  : s.summary.counts.pending
                    ? `Faltan ${s.summary.counts.pending} ${s.summary.counts.pending === 1 ? "nota" : "notas"} por registrar`
                    : undefined
              }
              onClick={s.openPublish}
            >
              <Send size={14} aria-hidden="true" />
              Publicar {s.period}
            </button>
          )}
        </div>
      </div>

      {s.problem && (
        <div className="animate-fade-in-up">
          <ProblemAlert problem={s.problem} />
        </div>
      )}

      {s.busy && !s.workspace ? (
        <div role="status" aria-label="Cargando calificaciones" className="space-y-3">
          <div className="flex gap-2.5">
            <Skeleton className="h-16 flex-1 rounded-[12px]" />
            <Skeleton className="h-16 flex-1 rounded-[12px]" />
            <Skeleton className="h-16 flex-1 rounded-[12px]" />
          </div>
          <Skeleton className="h-80 rounded-[14px]" />
        </div>
      ) : (
        <>
          {s.workspace && s.contextReady && (
            <ul className={styles.stats} aria-label={`Resumen de ${s.period}`}>
              <li className={styles.stat}>
                <span>Calificados</span>
                <strong className="tabular-nums">
                  {s.summary.graded}
                  <small> / {s.summary.total}</small>
                </strong>
                <span
                  className={styles.statBar}
                  style={
                    {
                      "--fill": s.summary.total ? s.summary.graded / s.summary.total : 0,
                    } as CSSProperties
                  }
                  aria-hidden="true"
                />
              </li>
              <li className={styles.stat}>
                <span>Promedio</span>
                <strong className="tabular-nums">{s.summary.average ?? "—"}</strong>
              </li>
              <li className={styles.stat} data-tone={s.summary.counts.failing ? "fail" : undefined}>
                <span>Reprobados</span>
                <strong className="tabular-nums">{s.summary.counts.failing}</strong>
              </li>
              <li className={styles.stat} data-tone={publication?.isPublished ? "pass" : undefined}>
                <span>Período en curso</span>
                <strong className={styles.statText}>
                  {publication?.isPublished ? (
                    <CircleCheck size={15} aria-hidden="true" />
                  ) : (
                    <Lock size={14} aria-hidden="true" />
                  )}
                  {s.period}
                  <small>
                    {publication?.isPublished
                      ? `publicado · v${publication.versionNumber}`
                      : "sin publicar"}
                  </small>
                </strong>
                <span className={styles.periodTrack} aria-hidden="true">
                  {GRADING_PERIODS.map((code) => (
                    <span
                      key={code}
                      data-state={
                        s.publishedPeriods.includes(code)
                          ? "published"
                          : code === s.period
                            ? "current"
                            : "locked"
                      }
                    />
                  ))}
                </span>
              </li>
            </ul>
          )}

          {s.workspace && (
            <p className={styles.metaLine}>
              <Info size={13} aria-hidden="true" />
              <span>
                {!leading && `${s.workspace.selectedSubjectName} · `}
                {s.workspace.selectedSectionLabel} · {s.workspace.selectedAcademicYearName}
                {policy && (
                  <>
                    {" · "}Política {policy.name} v{policy.versionNumber} · Mínima aprobatoria{" "}
                    <strong className="tabular-nums">{policy.minPassingScore}</strong>
                  </>
                )}
              </span>
            </p>
          )}

          <TeacherGradebook state={s} />

          {s.workspace?.canRecord && (
            <div
              className={styles.saveDock}
              data-open={s.dirtyCount > 0}
              inert={s.dirtyCount === 0}
            >
              <div className={styles.saveBar} role="region" aria-label="Cambios sin guardar">
                <p role="status">
                  <strong className="tabular-nums">{s.dirtyCount}</strong>{" "}
                  {s.dirtyCount === 1 ? "nota sin guardar" : "notas sin guardar"}
                  <span className={styles.saveHint}> · Guardar no publica el período</span>
                </p>
                <div className={styles.saveBarActions}>
                  <button
                    type="button"
                    className={styles.ghostAction}
                    disabled={s.busy}
                    onClick={s.discard}
                  >
                    <Undo2 size={14} aria-hidden="true" />
                    Descartar
                  </button>
                  <button
                    type="button"
                    className={styles.primaryAction}
                    disabled={!s.canEdit || !policy}
                    aria-describedby="grading-save-scope"
                    onClick={() => void s.save()}
                  >
                    <Check size={15} aria-hidden="true" />
                    {s.busy ? "Guardando…" : `Guardar ${s.dirtyCount === 1 ? "nota" : "notas"}`}
                  </button>
                </div>
                <span id="grading-save-scope" className="sr-only">
                  Se guardan los cambios de todas las páginas, incluidos los estudiantes ocultos por
                  la búsqueda o el filtro.
                </span>
              </div>
            </div>
          )}
          <GradingActions state={s} />
        </>
      )}
    </div>
  );
}
