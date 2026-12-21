"use client";
import type { ReactNode } from "react";
import { Info, RefreshCw } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { useCourseRecovery } from "../hooks/use-course-recovery";
import {
  RECOVERY_STATUS_META,
  buildCourseRecoveryRequest,
  canEnterCourseCompletive,
  canEnterCourseExtraordinary,
  describeRecoveryFormulas,
  resolveCourseRecoveryInputs,
  type CourseRecoveryRowDto,
} from "../schemas/course-recovery-schemas";
import styles from "./courses.module.css";

const TONE_BY_VARIANT = {
  success: "success",
  warning: "warning",
  destructive: "error",
  secondary: "neutral",
} as const;

export interface CourseRecoveryPanelProps {
  sectionId: string;
  subjectId: string;
  subjectName: string;
  csrfToken: string;
  leading?: ReactNode;
}

function RecoveryStudentCard({
  row,
  draft,
  minPassingScore,
  canEdit,
  saving,
  busy,
  onChange,
  onSave,
}: {
  row: CourseRecoveryRowDto;
  draft: { completive?: string; extraordinary?: string } | undefined;
  minPassingScore: number;
  canEdit: boolean;
  saving: boolean;
  busy: boolean;
  onChange: (patch: { completive?: string; extraordinary?: string }) => void;
  onSave: () => void;
}) {
  const inputs = resolveCourseRecoveryInputs(row, draft);
  const status = RECOVERY_STATUS_META[row.recoveryStatus];
  const build = buildCourseRecoveryRequest(row, draft);
  const invalid = !build.ok;
  const dirty = build.ok && build.changed;
  const completiveEnabled = canEdit && canEnterCourseCompletive(row);
  const extraEnabled = canEdit && canEnterCourseExtraordinary(row);
  const completiveId = `course-recovery-comp-${row.enrollmentId}`;
  const extraId = `course-recovery-extra-${row.enrollmentId}`;

  return (
    <li className={styles.recCard}>
      <div className={styles.recCardMain}>
        <div className={styles.recTitleLine}>
          <span className={styles.recName}>{row.studentFullName}</span>
          <span className={styles.recCode}>· {row.studentCode}</span>
        </div>
        <div className={styles.recMetaLine}>
          <span className={styles.recStatusChip} data-tone={TONE_BY_VARIANT[status.variant]}>
            {status.label}
          </span>
          <span className={styles.recScoreText}>
            Nota final: <strong>{row.finalScore.toFixed(1)}</strong>
            {row.recoveryScore !== null && (
              <>
                {" "}
                · Resultante: <strong>{row.recoveryScore.toFixed(1)}</strong> (mín.{" "}
                {minPassingScore})
              </>
            )}
          </span>
        </div>
      </div>

      <div className={styles.recControls}>
        <div className={styles.recField}>
          <label htmlFor={completiveId} className={styles.recFieldLabel}>
            Completiva
          </label>
          <input
            id={completiveId}
            type="text"
            inputMode="decimal"
            placeholder="0–100"
            className={styles.recInput}
            value={inputs.completive}
            disabled={!completiveEnabled || busy}
            aria-label={`Completiva de ${row.studentFullName}`}
            aria-invalid={invalid}
            onChange={(event) => onChange({ completive: event.target.value })}
          />
        </div>
        <div className={styles.recField}>
          <label htmlFor={extraId} className={styles.recFieldLabel}>
            Extraordinaria
          </label>
          <input
            id={extraId}
            type="text"
            inputMode="decimal"
            placeholder="0–100"
            className={styles.recInput}
            value={inputs.extraordinary}
            disabled={!extraEnabled || busy}
            aria-label={`Extraordinaria de ${row.studentFullName}`}
            aria-invalid={invalid}
            title={
              !canEnterCourseExtraordinary(row)
                ? row.recoveryStatus === "NotRequired"
                  ? "No aplica: el estudiante ya repite."
                  : "Se habilita si la completiva no aprueba."
                : undefined
            }
            onChange={(event) => onChange({ extraordinary: event.target.value })}
          />
        </div>
        {canEdit && row.recoveryStatus !== "NotRequired" && (
          <button
            type="button"
            className={styles.recSaveBtn}
            disabled={busy || invalid || !dirty}
            aria-label={`Guardar recuperación de ${row.studentFullName}`}
            onClick={onSave}
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
        )}
      </div>
      {invalid && <p className={styles.recError}>{build.message}</p>}
    </li>
  );
}

export function CourseRecoveryPanel({
  sectionId,
  subjectId,
  subjectName,
  csrfToken,
  leading,
}: CourseRecoveryPanelProps) {
  const technicalHidden = useTechnicalHidden();
  const s = useCourseRecovery(sectionId, subjectId, csrfToken);
  const data = s.data;
  const canEdit = Boolean(data?.canManage && data?.yearClosed);

  return (
    <section
      className={styles.recWrap}
      aria-label={`Recuperación de ${subjectName}`}
      aria-busy={s.busy}
    >
      <div className={styles.recHeader}>
        <div className={styles.recHeaderLeft}>
          {leading}
          <span className={styles.recSubtitle}>
            {!leading && `${subjectName} · `}
            {data ? `Año ${data.academicYearCode}` : "Recuperación de materia"}
            {data?.isTechnical && !technicalHidden ? " · Técnica" : ""}
          </span>
        </div>
        <button
          type="button"
          className={styles.recRefreshBtn}
          disabled={s.busy}
          onClick={s.refresh}
        >
          <RefreshCw size={15} className={s.busy ? styles.recSpin : undefined} aria-hidden="true" />
          {s.busy ? "Actualizando…" : "Actualizar"}
        </button>
      </div>

      {s.problem && (
        <div className="animate-fade-in-up">
          <ProblemAlert problem={s.problem} />
        </div>
      )}

      {s.loading && !data ? (
        <div role="status" aria-label="Cargando recuperaciones" className="space-y-3">
          <Skeleton className="h-14" />
          <Skeleton className="h-24" />
        </div>
      ) : !data ? null : (
        <>
          <p className={styles.recFormula}>
            <Info size={14} aria-hidden="true" />
            <span>{describeRecoveryFormulas(data.minPassingScore)}</span>
          </p>

          {!data.yearClosed && (
            <p className={styles.recNotice} role="status">
              El año escolar sigue abierto. Cuando se cierre el año y las notas finales queden
              fijas, podrás registrar las pruebas completivas y extraordinarias aquí.
            </p>
          )}

          {data.yearClosed && !data.canManage && (
            <p className={styles.recNotice} role="status">
              Solo lectura: únicamente el docente asignado a esta materia o la administración pueden
              registrar recuperaciones.
            </p>
          )}

          {data.rows.length === 0 ? (
            <div className={styles.recEmpty}>
              <EmptyState
                variant="school"
                className="animate-fade-in-up flex-1"
                title="Ningún estudiante requiere recuperación"
                description="Aquí aparecerán los estudiantes reprobados en esta materia cuando se hayan publicado las notas finales."
              />
            </div>
          ) : (
            <ul className={styles.recList}>
              {data.rows.map((row) => (
                <RecoveryStudentCard
                  key={row.enrollmentId}
                  row={row}
                  draft={s.drafts[row.enrollmentId]}
                  minPassingScore={data.minPassingScore}
                  canEdit={canEdit}
                  saving={s.savingId === row.enrollmentId}
                  busy={s.busy}
                  onChange={(patch) => s.updateDraft(row.enrollmentId, patch)}
                  onSave={() => s.saveRow(row)}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
