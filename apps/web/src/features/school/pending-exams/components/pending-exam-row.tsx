"use client";
import { RotateCcw } from "lucide-react";
import {
  PENDING_EXAM_STATUS_META,
  currentAttempt,
  currentAttemptNumber,
  describeAttempt,
  parseExamScore,
  pendingExamKey,
  scoreInputValue,
  type PendingExamItemDto,
} from "../schemas/pending-exam-schemas";
import type { PendingExamsState } from "../hooks/use-pending-exams";
import styles from "./pending-exams.module.css";

export function PendingExamRow({
  state: s,
  item,
  index,
}: {
  state: PendingExamsState;
  item: PendingExamItemDto;
  index: number;
}) {
  const key = pendingExamKey(item);
  const draft = s.drafts[key];
  const value = scoreInputValue(item, draft);
  const parsed = draft === undefined ? null : parseExamScore(draft);
  const invalid = parsed !== null && !parsed.ok;
  const busy = s.busyKey === key;
  const status = PENDING_EXAM_STATUS_META[item.status];
  const attempt = currentAttempt(item);
  const inputId = `pending-exam-${key.replace(":", "-")}`;
  const correction = attempt?.score !== null && attempt !== null;
  return (
    <li className={styles.row} style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}>
      <div className={styles.rowMain}>
        <div className={styles.rowTitle}>
          <span className={styles.student}>{item.studentFullName}</span>
          <span className={styles.meta}>
            {item.studentCode}
            {item.currentSectionLabel ? ` · ${item.currentSectionLabel}` : " · sin curso asignado"}
          </span>
        </div>
        <p className={styles.subject}>
          <strong>{item.subjectName}</strong>
          <span>
            de {item.originGradeName} ({item.originYearCode}) · aprueba con {item.minPassingScore}
          </span>
        </p>
        {item.attempts.length > 0 && (
          <ol className={styles.attempts} aria-label={`Intentos de ${item.subjectName}`}>
            {item.attempts.map((entry) => (
              <li key={entry.number} className={styles.attempt}>
                <span>{describeAttempt(entry, item.minPassingScore)}</span>
                {entry.recordedByName && (
                  <span className={styles.by}>· {entry.recordedByName}</span>
                )}
                {entry.grantReason && (
                  <span className={styles.reason}>
                    Oportunidad dada por {entry.grantedByName ?? "la administración"}:{" "}
                    {entry.grantReason}
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className={styles.rowSide}>
        <span className={styles.statusChip} data-tone={status.tone}>
          {status.label}
          {item.attempts.length > 1 && ` · intento ${currentAttemptNumber(item)}`}
        </span>
        {item.canRecord && (
          <form
            className={styles.scoreForm}
            onSubmit={(event) => {
              event.preventDefault();
              void s.saveScore(item);
            }}
          >
            <label htmlFor={inputId} className="sr-only">
              Nota del examen de {item.subjectName} de {item.studentFullName} (0–100)
            </label>
            <input
              id={inputId}
              type="text"
              inputMode="decimal"
              className={styles.scoreInput}
              placeholder="Nota"
              value={value}
              disabled={busy}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${inputId}-error` : undefined}
              onChange={(event) => s.setDraft(item, event.target.value)}
            />
            <button
              type="submit"
              className={styles.primaryAction}
              disabled={busy || draft === undefined || invalid}
            >
              {busy ? "Guardando…" : correction ? "Corregir" : "Guardar"}
            </button>
            {invalid && parsed && !parsed.ok && (
              <span id={`${inputId}-error`} className={styles.scoreError}>
                {parsed.message}
              </span>
            )}
          </form>
        )}
        {item.canGrantRetry && (
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={busy}
            onClick={() => s.openRetry(item)}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Dar otra oportunidad
          </button>
        )}
        {item.status === "Failed" && !item.canGrantRetry && (
          <span className={styles.hint}>
            Repite el grado salvo que la administración dé otra oportunidad.
          </span>
        )}
      </div>
    </li>
  );
}
