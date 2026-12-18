"use client";
import { ActionDialog } from "@/components/shared/action-dialog";
import { RETRY_REASON_MAX, currentAttemptNumber } from "../schemas/pending-exam-schemas";
import type { PendingExamsState } from "../hooks/use-pending-exams";
import styles from "./pending-exams.module.css";

export function PendingExamRetryDialog({ state: s }: { state: PendingExamsState }) {
  const item = s.retryItem;
  if (!item) return null;
  const busy = s.busyKey !== null;
  return (
    <ActionDialog open title="Dar otra oportunidad" busy={busy} onClose={s.closeRetry}>
      <div className={styles.dialogBody}>
        <p className={styles.dialogText}>
          {item.studentFullName} reprobó {item.subjectName} ({item.originYearCode}) en el intento{" "}
          {currentAttemptNumber(item)}. Se abrirá el intento {currentAttemptNumber(item) + 1} y,
          mientras tanto, su promoción queda en espera.
        </p>
        <label className={styles.dialogLabel} htmlFor="pending-exam-retry-reason">
          Motivo *
        </label>
        <textarea
          id="pending-exam-retry-reason"
          className={styles.reasonInput}
          rows={3}
          maxLength={RETRY_REASON_MAX}
          placeholder="Ej.: presentó excusa médica el día del examen."
          value={s.retryReason}
          disabled={busy}
          aria-invalid={!!s.retryProblem}
          aria-describedby={s.retryProblem ? "pending-exam-retry-error" : undefined}
          onChange={(event) => s.setRetryReason(event.target.value)}
        />
        {s.retryProblem && (
          <p id="pending-exam-retry-error" className={styles.scoreError} role="alert">
            {s.retryProblem}
          </p>
        )}
        <div className={styles.dialogActions}>
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={busy}
            onClick={s.closeRetry}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={styles.primaryAction}
            disabled={busy}
            onClick={() => void s.confirmRetry()}
          >
            {busy ? "Guardando…" : "Dar otra oportunidad"}
          </button>
        </div>
      </div>
    </ActionDialog>
  );
}
