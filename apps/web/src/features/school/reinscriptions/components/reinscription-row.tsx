import { ArrowRight, ChevronDown } from "lucide-react";
import {
  RECOVERY_STATUS_META,
  REINSCRIPTION_RESULT_META,
  REINSCRIPTION_STATUS_META,
  describeCarriedCount,
  formatPublishedPeriods,
  formatSubjectScore,
  hasCarriedSubjects,
  listCarryOverSubjects,
  type ReinscriptionResult,
  type ReinscriptionRowDto,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";
import styles from "./reinscriptions.module.css";

type Tone = "success" | "warning" | "error" | "neutral";

const TONE_BY_VARIANT: Record<string, Tone> = {
  success: "success",
  warning: "warning",
  destructive: "error",
  secondary: "neutral",
  outline: "neutral",
};

function SubjectsDetail({
  row,
  result,
  open,
}: {
  row: ReinscriptionRowDto;
  result: ReinscriptionResult;
  open: boolean;
}) {
  const carried = listCarryOverSubjects(row, result);
  return (
    <div
      id={`reinscription-subjects-${row.sourceEnrollmentId}`}
      className={styles.collapse}
      data-open={open}
    >
      <div className={styles.collapseInner} inert={!open}>
        <ul className={styles.subjects}>
          {row.subjects.map((subject) => {
            const periods = formatPublishedPeriods(subject);
            const recovery = subject.recoveryStatus
              ? RECOVERY_STATUS_META[subject.recoveryStatus]
              : null;
            return (
              <li key={subject.subjectId} className={styles.subject} data-failed={subject.isFailed}>
                <span className={styles.subjectName}>{subject.subjectName}</span>
                <span className={styles.subjectScore}>
                  {periods && <span className={styles.subjectIncomplete}>{periods}</span>}
                  {recovery && (
                    <span
                      className={styles.statusChip}
                      data-tone={TONE_BY_VARIANT[recovery.variant]}
                    >
                      {recovery.label}
                      {subject.recoveryScore !== null
                        ? ` · ${subject.recoveryScore.toFixed(1)}`
                        : ""}
                    </span>
                  )}
                  <strong>{formatSubjectScore(subject)}</strong>
                </span>
              </li>
            );
          })}
        </ul>
        {carried.length > 0 && (
          <p className={styles.carryNote}>
            Pasaría debiendo: {carried.map((subject) => subject.subjectName).join(", ")}
          </p>
        )}
      </div>
    </div>
  );
}

export function ReinscriptionRow({
  state: s,
  row,
  index,
}: {
  state: ReinscriptionsWorkspaceState;
  row: ReinscriptionRowDto;
  index: number;
}) {
  const id = row.sourceEnrollmentId;
  const busy = s.isPending;
  const resolved = s.resolve(row);
  const meta = REINSCRIPTION_RESULT_META[row.computedResult];
  const status = REINSCRIPTION_STATUS_META[row.status ?? "Undecided"];
  const open = s.expanded.has(id);
  const targetGrade = s.gradeNames.get(resolved.gradeLevelId);
  const subjectsLabel =
    row.failedSubjectsCount === 0
      ? "Ninguna reprobada"
      : `${row.failedSubjectsCount} ${row.failedSubjectsCount === 1 ? "reprobada" : "reprobadas"}`;
  const subjectsTone: Tone =
    row.failedSubjectsCount > 0 ? "error" : row.incompleteSubjectsCount > 0 ? "warning" : "neutral";

  return (
    <li
      className={styles.card}
      data-decision={row.status ?? "Undecided"}
      style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
    >
      <div className={styles.cardMain}>
        <div className={styles.cardTitleLine}>
          <span className={styles.cardName}>{row.studentFullName}</span>
          <span className={styles.cardCode}>· {row.studentCode}</span>
        </div>

        <div className={styles.cardStatusLine}>
          <span className={styles.statusChip} data-tone={TONE_BY_VARIANT[meta.variant]}>
            {meta.label}
          </span>
          <span className={styles.gradePath}>
            {row.sourceGradeLevelName}
            <ArrowRight size={13} aria-hidden="true" />
            <span className={styles.gradeTarget} data-missing={!targetGrade || undefined}>
              {targetGrade ?? "Grado por definir"}
            </span>
          </span>
        </div>

        <ul className={styles.chipRow} aria-label="Detalle del resultado">
          <li>
            <button
              type="button"
              className={styles.expander}
              data-tone={subjectsTone}
              aria-expanded={open}
              aria-controls={`reinscription-subjects-${id}`}
              aria-label={`${subjectsLabel} de ${row.studentFullName}: ${open ? "ocultar" : "ver"} detalle`}
              disabled={!row.subjects.length}
              onClick={() => s.toggleExpanded(id)}
            >
              {subjectsLabel}
              {row.incompleteSubjectsCount > 0
                ? ` · ${row.incompleteSubjectsCount} incompletas`
                : ""}
              {row.subjects.length > 0 && (
                <ChevronDown size={13} className={styles.chevron} aria-hidden="true" />
              )}
            </button>
          </li>
          {hasCarriedSubjects(row) && (
            <li className={styles.infoChip} data-tone="warning">
              {describeCarriedCount(row.carriedSubjects.length)}
            </li>
          )}
          {row.decisionSource === "Leader" && (
            <li className={styles.infoChip} data-tone="info">
              Decidido por el encargado
            </li>
          )}
          {resolved.override && (
            <li className={styles.infoChip} data-tone="info">
              Ajustado: {REINSCRIPTION_RESULT_META[resolved.override].label}
            </li>
          )}
        </ul>

        {row.decisionSource === "Leader" && row.leaderNote && (
          <p className={styles.leaderNote}>{row.leaderNote}</p>
        )}

        <SubjectsDetail row={row} result={resolved.result} open={open} />
      </div>

      <div className={styles.cardSide}>
        {s.canManage ? (
          <>
            <div
              className={styles.decisionGroup}
              role="group"
              aria-label={`Decisión para ${row.studentFullName}`}
            >
              <button
                type="button"
                className={styles.decisionBtn}
                data-kind="reinscribe"
                data-active={row.status === "Reinscribed"}
                aria-pressed={row.status === "Reinscribed"}
                disabled={busy}
                onClick={() => s.decideRow(row, "Reinscribed")}
              >
                Reinscribir
              </button>
              <button
                type="button"
                className={styles.decisionBtn}
                data-kind="leave"
                data-active={row.status === "NotReturning"}
                aria-pressed={row.status === "NotReturning"}
                disabled={busy}
                onClick={() => s.decideRow(row, "NotReturning")}
              >
                No regresa
              </button>
            </div>
            <div className={styles.cardLinks}>
              <button
                type="button"
                className={styles.cardLink}
                disabled={busy}
                aria-label={`Ver detalle de ${row.studentFullName}`}
                onClick={() => s.openPanel(row)}
              >
                Detalle
              </button>
            </div>
          </>
        ) : (
          <span className={styles.statusChip} data-tone={TONE_BY_VARIANT[status.variant]}>
            {status.label}
          </span>
        )}
      </div>
    </li>
  );
}
