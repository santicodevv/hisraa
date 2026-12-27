import {
  AlertCircle,
  Check,
  CircleCheck,
  CircleX,
  Clock,
  FileText,
  Lock,
  MessageSquare,
  Plus,
} from "lucide-react";
import type { ReactNode } from "react";
import { ATTENDANCE_OPTIONS } from "../schemas/attendance-view";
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
  onEditNote,
}: {
  state: AttendanceWorkspaceState;
  student: AttendanceWorkspaceState["roster"][number];
  index: number;
  onEditNote?: (enrollmentId: string) => void;
}) {
  const status = ATTENDANCE_OPTIONS.find((option) => option.value === student.effectiveStatus);
  const canEdit = s.canEdit && !student.isSaved;
  const isExcused = student.effectiveStatus === "Excused";
  const noteText = student.effectiveJustificationNote.trim();
  const hasNote = noteText.length > 0;
  const activeIndex = ATTENDANCE_OPTIONS.findIndex(
    (option) => option.value === student.effectiveStatus,
  );

  function handleSelectStatus(next: AttendanceStatus) {
    s.setStudentStatus(student.enrollmentId, next);
    if (next === "Excused" && !hasNote) {
      onEditNote?.(student.enrollmentId);
    }
  }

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
          {student.sectionCode && (
            <span className={styles.sectionTag}>Sección {student.sectionCode}</span>
          )}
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

        {hasNote ? (
          <p className={styles.notePreview} data-saved={student.isSaved || undefined}>
            {student.isSaved ? (
              <Check size={13} aria-hidden="true" />
            ) : isExcused ? (
              <FileText size={13} aria-hidden="true" />
            ) : (
              <MessageSquare size={13} aria-hidden="true" />
            )}
            <span>
              <strong>{isExcused ? "Excusa:" : "Observación:"}</strong> {noteText}
            </span>
          </p>
        ) : (
          !student.isSaved &&
          student.excuseReasonMissing && (
            <p className={styles.excuseMissing}>
              <AlertCircle size={13} aria-hidden="true" />
              <span>Indica el motivo de la excusa.</span>
            </p>
          )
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
                    onChange={() => handleSelectStatus(option.value)}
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

        {canEdit && (
          <button
            type="button"
            className={styles.noteToggle}
            data-urgent={student.excuseReasonMissing || undefined}
            onClick={() => onEditNote?.(student.enrollmentId)}
          >
            {isExcused ? (
              hasNote ? (
                "Editar motivo"
              ) : (
                <>
                  <Plus size={12} aria-hidden="true" /> Agregar motivo
                </>
              )
            ) : hasNote ? (
              "Editar observación"
            ) : (
              <>
                <Plus size={12} aria-hidden="true" /> Añadir observación
              </>
            )}
          </button>
        )}
      </div>
    </li>
  );
}
