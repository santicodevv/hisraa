"use client";
import { useId } from "react";
import { useReportCardObservation } from "../hooks/use-report-card-observation";
import { OBSERVATION_MAX_LENGTH, type ReportCardDocumentDto } from "../schemas/report-card-schemas";
import styles from "./report-cards.module.css";

export function ReportCardObservation({
  document,
  csrfToken,
  onDirtyChange,
  onSaved,
}: {
  document: ReportCardDocumentDto;
  csrfToken: string;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: (text: string) => void;
}) {
  const s = useReportCardObservation(document, csrfToken, onDirtyChange, onSaved);
  const id = useId();
  return (
    <section className={styles.observation}>
      <div className={styles.observationHead}>
        <label htmlFor={id}>Tu observación en este boletín</label>
        <span className="tabular-nums">
          {s.text.length}/{OBSERVATION_MAX_LENGTH}
        </span>
      </div>
      <textarea
        id={id}
        rows={3}
        maxLength={OBSERVATION_MAX_LENGTH}
        value={s.text}
        disabled={s.busy}
        placeholder="Escribe algo para la familia (opcional)"
        aria-invalid={!!s.error}
        onChange={(event) => s.change(event.target.value)}
      />
      {s.error && <p className={styles.fieldError}>{s.error}</p>}
      {s.dirty && (
        <div className={styles.observationActions}>
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={s.busy}
            onClick={s.discard}
          >
            Descartar
          </button>
          <button
            type="button"
            className={styles.primaryAction}
            disabled={s.busy || !!s.error}
            onClick={() => void s.save()}
          >
            {s.busy ? "Guardando…" : "Guardar observación"}
          </button>
        </div>
      )}
    </section>
  );
}
