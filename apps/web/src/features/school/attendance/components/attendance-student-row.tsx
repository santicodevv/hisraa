import { MessageSquarePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SchoolFormField } from "../../components/school-form-field";
import { ATTENDANCE_NOTE_MAX_LENGTH, ATTENDANCE_OPTIONS } from "../schemas/attendance-view";
import type { AttendanceStatus } from "@/lib/api/types";
import type { AttendanceWorkspaceState } from "../hooks/use-attendance-workspace";
import styles from "./attendance.module.css";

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
  return (
    <li
      key={student.enrollmentId}
      className={styles.student}
      data-dirty={student.isDirty || undefined}
    >
      <div className={styles.studentIdentity}>
        <span aria-hidden="true" className={styles.studentNumber}>
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-school-button font-semibold">{student.studentFullName}</h3>
            {student.isSaved ? (
              <Badge variant="secondary">Guardado</Badge>
            ) : (
              student.effectiveStatus === null && <Badge variant="secondary">Sin marcar</Badge>
            )}
            {student.isDirty && <Badge variant="warning">Sin guardar</Badge>}
          </div>
          <p className="text-school-label text-school-secondary mt-1">{student.studentCode}</p>
        </div>
      </div>
      {s.data.canRecord && !student.isSaved ? (
        <SegmentedControl
          className={styles.statusControl}
          name={`attendance-${student.enrollmentId}`}
          label={`Asistencia de ${student.studentFullName}`}
          value={student.effectiveStatus ?? ""}
          disabled={!canEdit}
          options={ATTENDANCE_OPTIONS}
          onValueChange={(value) =>
            s.setStudentStatus(student.enrollmentId, value as AttendanceStatus)
          }
        />
      ) : (
        <Badge
          variant={
            student.effectiveStatus === "Absent"
              ? "destructive"
              : student.effectiveStatus === "Late"
                ? "warning"
                : student.effectiveStatus === "Present"
                  ? "success"
                  : "secondary"
          }
        >
          {status?.label ?? "Sin marcar"}
        </Badge>
      )}
      {student.isSaved ? (
        <div className={styles.note}>
          <p className="text-school-label text-school-secondary">
            {student.effectiveStatus === "Excused" ? "Motivo de la excusa" : "Observación"}
          </p>
          <p className="text-school-small mt-1 break-words">
            {student.effectiveJustificationNote || "Sin observación"}
          </p>
        </div>
      ) : student.effectiveStatus === "Excused" ? (
        <SchoolFormField
          className={styles.note}
          id={noteId}
          label="Motivo de la excusa (obligatorio)"
          hint="Explica el motivo de la excusa. Máximo 300 caracteres."
          error={student.excuseReasonMissing ? "Indica el motivo de la excusa." : undefined}
        >
          <Input
            id={noteId}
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
      ) : (
        <details className={styles.note}>
          <summary>
            <MessageSquarePlus className="size-3.5" aria-hidden="true" />
            {student.effectiveJustificationNote
              ? `Observación: ${student.effectiveJustificationNote}`
              : "Añadir observación"}
            {student.effectiveStatus === null && (
              <span className="text-school-muted"> · Sin marcar</span>
            )}
          </summary>
          <div className="pt-2">
            <label className="sr-only" htmlFor={noteId}>
              Observación de {student.studentFullName}
            </label>
            <Input
              id={noteId}
              maxLength={ATTENDANCE_NOTE_MAX_LENGTH}
              value={student.effectiveJustificationNote}
              disabled={!canEdit}
              placeholder="Observación opcional"
              aria-describedby={noteId + "-hint"}
              onChange={(event) => s.setStudentNote(student.enrollmentId, event.target.value)}
            />
            <p id={noteId + "-hint"} className="text-school-label text-school-muted mt-1.5">
              Máximo 300 caracteres. Escribir una observación no marca la asistencia.
            </p>
          </div>
        </details>
      )}
    </li>
  );
}
