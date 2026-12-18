"use client";
import { useState, type FormEvent } from "react";
import { FileText, MessageSquare, Trash2, X } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { useSchoolDialog } from "../../hooks/use-school-dialog";
import { ATTENDANCE_NOTE_MAX_LENGTH } from "../schemas/attendance-view";
import type { AttendanceRosterRow } from "../schemas/attendance-types";
import styles from "./attendance.module.css";

export interface AttendanceNoteDialogProps {
  student: AttendanceRosterRow;
  onSave: (note: string) => void;
  onClose: () => void;
}

export function AttendanceNoteDialog({ student, onSave, onClose }: AttendanceNoteDialogProps) {
  const ref = useSchoolDialog(true);
  const isExcused = student.effectiveStatus === "Excused";
  const [draft, setDraft] = useState(student.effectiveJustificationNote);
  const [submitted, setSubmitted] = useState(false);

  const trimmed = draft.trim();
  const missingRequired = isExcused && trimmed.length === 0;
  const showError = submitted && missingRequired;
  const hasExisting = student.effectiveJustificationNote.trim().length > 0;
  const inputId = `attendance-note-${student.enrollmentId}`;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (missingRequired) return;
    onSave(draft);
    onClose();
  }

  return (
    <Dialog
      ref={ref}
      className={styles.noteDialog}
      aria-labelledby="attendance-note-dialog-title"
      aria-describedby="attendance-note-dialog-hint"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form className={styles.noteDialogForm} onSubmit={handleSubmit} noValidate>
        <div className={styles.noteDialogHead}>
          <div className={styles.noteDialogTitleWrap}>
            <span className={styles.noteDialogIcon} data-tone={isExcused ? "info" : "neutral"}>
              {isExcused ? (
                <FileText size={16} aria-hidden="true" />
              ) : (
                <MessageSquare size={16} aria-hidden="true" />
              )}
            </span>
            <div className={styles.noteDialogTitles}>
              <h2 id="attendance-note-dialog-title" className={styles.noteDialogTitle}>
                {isExcused ? "Motivo de la excusa (obligatorio)" : "Observación de asistencia"}
              </h2>
              <p className={styles.noteDialogSub}>
                {student.studentFullName} · {student.studentCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            className={styles.noteDialogClose}
            aria-label="Cerrar"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.noteDialogBody}>
          <label htmlFor={inputId} className="sr-only">
            {isExcused
              ? `Motivo de la excusa de ${student.studentFullName}`
              : `Observación de ${student.studentFullName}`}
          </label>
          <textarea
            id={inputId}
            autoFocus
            rows={3}
            className={styles.noteTextarea}
            maxLength={ATTENDANCE_NOTE_MAX_LENGTH}
            value={draft}
            required={isExcused}
            aria-required={isExcused ? "true" : undefined}
            aria-invalid={showError ? "true" : undefined}
            aria-describedby={
              showError
                ? "attendance-note-dialog-error attendance-note-dialog-hint"
                : "attendance-note-dialog-hint"
            }
            placeholder={
              isExcused
                ? "Ej. cita médica o situación familiar…"
                : "Escribe una observación opcional…"
            }
            onChange={(event) => {
              setDraft(event.target.value);
              if (submitted) setSubmitted(false);
            }}
          />
          {showError && (
            <p id="attendance-note-dialog-error" role="alert" className={styles.noteDialogError}>
              Indica el motivo de la excusa.
            </p>
          )}
          <div className={styles.noteDialogMeta}>
            <span id="attendance-note-dialog-hint">
              {isExcused
                ? "Obligatorio antes de guardar la asistencia."
                : "Escribir una observación no marca la asistencia."}
            </span>
            <span className="tabular-nums">
              {draft.length}/{ATTENDANCE_NOTE_MAX_LENGTH}
            </span>
          </div>
        </div>

        <div className={styles.noteDialogFoot}>
          {!isExcused && hasExisting && (
            <button
              type="button"
              className={styles.noteDialogRemove}
              onClick={() => {
                onSave("");
                onClose();
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
              Quitar
            </button>
          )}
          <div className={styles.noteDialogActions}>
            <button type="button" className={styles.secondaryAction} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={styles.primaryAction}>
              Guardar
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
