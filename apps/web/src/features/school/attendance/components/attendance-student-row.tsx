import { Check, CircleCheck, CircleX, Clock, FileText, Lock, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { SchoolFormField } from "../../components/school-form-field";
import { ATTENDANCE_NOTE_MAX_LENGTH, ATTENDANCE_OPTIONS } from "../schemas/attendance-view";
import type { AttendanceStatus } from "@/lib/api/types";
import type { AttendanceWorkspaceState } from "../hooks/use-attendance-workspace";
import styles from "./attendance.module.css";

const STATUS_ICONS: Record<AttendanceStatus, ReactNode> = {
  Present: <CircleCheck size={13} aria-hidden="true" />,
  Absent: <CircleX size={13} aria-hidden="true" />,
  Late: <Clock size={13} aria-hidden="true" />,
  Excused: <FileText size={13} aria-hidden="true" />,
};

const STATUS_TONE: Record<AttendanceStatus, string> = {
  Present: "success",
  Absent: "error",
  Late: "warning",
  Excused: "info",
};

export function AttendanceStudentRow({
  state: s,
  student,
  index,
}: {
  state: AttendanceWorkspaceState;
  student: AttendanceWorkspaceState["roster"][number];
  index: number;
}) {
  const status = ATTENDANCE_OPTIONS.find((option) => option.value === student.effectiveStatus);
  const noteId = `attendance-note-${student.enrollmentId}`;
  const canEdit = s.canEdit && !student.isSaved;
  const activeIndex = ATTENDANCE_OPTIONS.findIndex(
    (option) => option.value === student.effectiveStatus,
  );
  return (
    <li
      key={student.enrollmentId}
      className={styles.student}
      data-dirty={student.isDirty || undefined}
      data-saved={student.isSaved || undefined}
      style={{ animationDelay: `${Math.min(index % 10, 10) * 20}ms` }}
    >
      <div className={styles.studentMain}>
        <div className={styles.studentNameLine}>
          <strong className={styles.studentName}>{student.studentFullName}</strong>
          <span className={styles.studentCode}>· {student.studentCode}</span>
        </div>

        <div className={styles.studentStatusRow}>
          {student.effectiveStatus ? (
            <span className={styles.statusPill} data-tone={STATUS_TONE[student.effectiveStatus]}>
              {STATUS_ICONS[student.effectiveStatus]}
              {status?.label}
            </span>
          ) : (
            <span className={styles.statusPill} data-tone="pending">
              Sin marcar
            </span>
          )}
          {student.isSaved && (
            <span className={styles.metaTag}>
              <Lock size={12} aria-hidden="true" />
              Guardado
            </span>
          )}
          {student.isDirty && <span className={styles.dirtyMeta}>· Sin guardar</span>}
        </div>

        {student.isSaved && student.effectiveJustificationNote && (
          <p className={styles.savedNote}>
            <Check size={13} aria-hidden="true" />
            <span>
              {student.effectiveStatus === "Excused" ? "Excusa: " : "Observación: "}
              {student.effectiveJustificationNote}
            </span>
          </p>
        )}
      </div>

      <div className={styles.studentSide}>
        {s.data.canRecord && !student.isSaved ? (
          <fieldset
            className={styles.seg}
            disabled={!canEdit}
            data-tone={student.effectiveStatus ?? "none"}
            data-empty={activeIndex < 0}
            aria-label={`Asistencia de ${student.studentFullName}`}
            style={
              {
                "--seg-count": ATTENDANCE_OPTIONS.length,
                "--seg-index": Math.max(activeIndex, 0),
              } as React.CSSProperties
            }
          >
            <legend className="sr-only">Asistencia de {student.studentFullName}</legend>
            <span className={styles.segIndicator} aria-hidden="true" />
            {ATTENDANCE_OPTIONS.map((option) => {
              const selected = student.effectiveStatus === option.value;
              return (
                <label
                  key={option.value}
                  className={styles.segItem}
                  data-selected={selected || undefined}
                >
                  <input
                    type="radio"
                    name={`attendance-${student.enrollmentId}`}
                    value={option.value}
                    checked={selected}
                    disabled={!canEdit}
                    className="sr-only"
                    onChange={() => s.setStudentStatus(student.enrollmentId, option.value)}
                  />
                  <span>{option.label}</span>
                </label>
              );
            })}
          </fieldset>
        ) : (
          <span
            className={styles.readonlyPill}
            data-tone={student.effectiveStatus ? STATUS_TONE[student.effectiveStatus] : "neutral"}
          >
            {student.effectiveStatus && STATUS_ICONS[student.effectiveStatus]}
            {status?.label ?? "Sin marcar"}
          </span>
        )}

        {!student.isSaved && student.effectiveStatus !== "Excused" && (
          <details className={styles.note}>
            <summary>
              <Plus size={12} aria-hidden="true" />
              <span>
                {student.effectiveJustificationNote
                  ? `Observación: ${student.effectiveJustificationNote}`
                  : "Añadir observación"}
              </span>
            </summary>
            <div className={styles.noteDrawer}>
              <label className="sr-only" htmlFor={noteId}>
                Observación de {student.studentFullName}
              </label>
              <input
                id={noteId}
                type="text"
                className={styles.noteInput}
                maxLength={ATTENDANCE_NOTE_MAX_LENGTH}
                value={student.effectiveJustificationNote}
                disabled={!canEdit}
                placeholder="Observación opcional"
                aria-describedby={noteId + "-hint"}
                onChange={(event) => s.setStudentNote(student.enrollmentId, event.target.value)}
              />
              <p id={noteId + "-hint"} className={styles.noteHint}>
                Máximo 300 caracteres. Escribir una observación no marca la asistencia.
              </p>
            </div>
          </details>
        )}
      </div>

      {!student.isSaved && student.effectiveStatus === "Excused" && (
        <SchoolFormField
          className={styles.excuseField}
          id={noteId}
          label="Motivo de la excusa (obligatorio)"
          hint="Explica el motivo de la excusa. Máximo 300 caracteres."
          error={student.excuseReasonMissing ? "Indica el motivo de la excusa." : undefined}
        >
          <input
            id={noteId}
            type="text"
            className={styles.noteInput}
            maxLength={ATTENDANCE_NOTE_MAX_LENGTH}
            value={student.effectiveJustificationNote}
            disabled={!canEdit}
            required
            aria-required="true"
            aria-invalid={student.excuseReasonMissing || undefined}
            aria-describedby={`${noteId}-hint${student.excuseReasonMissing ? ` ${noteId}-error` : ""}`}
            placeholder="Ej. cita médica o situación familiar"
            onChange={(event) => s.setStudentNote(student.enrollmentId, event.target.value)}
          />
        </SchoolFormField>
      )}
    </li>
  );
}
