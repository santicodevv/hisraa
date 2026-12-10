import { Input } from "@/components/ui/input";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { SchoolFormField } from "../../components/school-form-field";
import {
  ENROLLMENT_STATUS_OPTIONS,
  getEnrollmentStatusMeta,
} from "@/features/school/students/schemas/students-schemas";
import type { EnrollmentsWorkspaceState } from "../hooks/use-enrollments-workspace";
import { EnrollmentIcon } from "./enrollment-icon";
import styles from "./enrollments.module.css";

export function EnrollmentStatusPanel({ state: s }: { state: EnrollmentsWorkspaceState }) {
  const target = s.statusTarget;
  if (!target) return null;
  const requiresReason =
    s.statusTargetValue === "Withdrawn" || s.statusTargetValue === "Transferred";
  const errors = s.statusForm.formState.errors;

  return (
    <SchoolSidePanel
      title="Cambiar estado de matrícula"
      subtitle={`${target.studentFullName} · ${target.studentCode}`}
      titleId={s.id + "-status-panel-title"}
      busy={s.busy}
      onClose={s.closeStatusPanel}
      onExitAnimationReady={s.registerStatusPanelExit}
      onSubmit={s.submitStatusChange}
      submitLabel="Actualizar estado"
    >
      <p className="text-school-small text-school-secondary">
        Estado actual:{" "}
        <strong className="text-school-ink font-semibold">
          {getEnrollmentStatusMeta(target.status).label}
        </strong>
      </p>
      <SchoolFormField
        id={s.id + "-target-status"}
        label="Nuevo estado *"
        error={errors.targetStatus?.message}
      >
        <div className={styles.selectWrap}>
          <select
            id={s.id + "-target-status"}
            className={styles.select}
            disabled={s.busy}
            aria-invalid={!!errors.targetStatus}
            {...s.statusForm.register("targetStatus")}
          >
            {ENROLLMENT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className={styles.selectIcon}>
            <EnrollmentIcon name="down" />
          </span>
        </div>
      </SchoolFormField>
      <SchoolFormField
        id={s.id + "-status-reason"}
        label={
          requiresReason ? "Motivo del retiro o traslado *" : "Observación o motivo (opcional)"
        }
        error={errors.reason?.message}
        hint={
          requiresReason
            ? "Obligatorio al retirar o trasladar un estudiante."
            : "Opcional para documentar el cambio en el historial."
        }
      >
        <Input
          id={s.id + "-status-reason"}
          placeholder={
            requiresReason
              ? "Ej. Traslado a otro centro educativo / cambio de domicilio"
              : "Observación adicional"
          }
          disabled={s.busy}
          aria-invalid={!!errors.reason}
          aria-describedby={
            errors.reason ? `${s.id}-status-reason-error` : `${s.id}-status-reason-hint`
          }
          {...s.statusForm.register("reason")}
        />
      </SchoolFormField>
    </SchoolSidePanel>
  );
}
