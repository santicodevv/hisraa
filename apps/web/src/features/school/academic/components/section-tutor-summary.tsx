import { Pencil, UserRound } from "lucide-react";
import type { SectionTutorEntry } from "../hooks/use-section-tutor";
import styles from "./academic.module.css";

export function SectionTutorSummary({
  entry,
  sectionLabel,
  canManage,
  disabled,
  onManage,
}: {
  entry?: SectionTutorEntry;
  sectionLabel: string;
  canManage: boolean;
  disabled: boolean;
  onManage?: () => void;
}) {
  if (!entry || entry.status === "loading") {
    return (
      <div className={styles.tutorBox} role="status">
        <span className={styles.tutorIcon} data-tone="muted" aria-hidden="true">
          <UserRound size={14} />
        </span>
        <span className={styles.tutorMuted}>Consultando tutor…</span>
      </div>
    );
  }

  if (entry.status === "error") {
    return (
      <div className={styles.tutorBox}>
        <span className={styles.tutorIcon} data-tone="muted" aria-hidden="true">
          <UserRound size={14} />
        </span>
        <div className={styles.tutorBody}>
          <span className={styles.tutorMuted} role="status">
            No se pudo consultar el tutor.
          </span>
          {canManage && (
            <button
              type="button"
              className={styles.tutorAssignBtn}
              disabled={disabled || !onManage}
              onClick={onManage}
            >
              Consultar tutor
            </button>
          )}
        </div>
      </div>
    );
  }

  if (entry.tutor) {
    return (
      <div className={styles.tutorBox}>
        <span className={styles.tutorIcon} data-tone="active" aria-hidden="true">
          <UserRound size={14} />
        </span>
        <div className={styles.tutorBody}>
          <span className={styles.tutorLabel}>Tutor del curso</span>
          <span className={styles.tutorName}>{entry.tutor.tutorDisplayName}</span>
        </div>
        {canManage && (
          <button
            type="button"
            className={styles.tutorActionBtn}
            disabled={disabled || !onManage}
            aria-label={`Cambiar docente tutor de ${sectionLabel}`}
            title="Cambiar docente tutor"
            onClick={onManage}
          >
            <Pencil size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={styles.tutorBox} data-empty="true">
      <span className={styles.tutorIcon} data-tone="muted" aria-hidden="true">
        <UserRound size={14} />
      </span>
      <div className={styles.tutorBody}>
        <span className={styles.tutorMuted}>Sin tutor asignado</span>
      </div>
      {canManage && (
        <button
          type="button"
          className={styles.tutorAssignBtn}
          disabled={disabled || !onManage}
          onClick={onManage}
        >
          Asignar tutor
        </button>
      )}
    </div>
  );
}
