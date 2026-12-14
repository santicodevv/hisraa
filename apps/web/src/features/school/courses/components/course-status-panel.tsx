import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { SchoolFormField } from "../../components/school-form-field";
import {
  ENROLLMENT_STATUS_OPTIONS,
  getEnrollmentStatusMeta,
  type ChangeEnrollmentStatusFormValues,
} from "@/features/school/students/schemas/students-schemas";
import type { CourseStudentActionsState } from "../hooks/use-course-student-actions";

export function CourseStatusPanel({ state: s }: { state: CourseStudentActionsState }) {
  const student = s.statusTarget;
  if (!student) return null;
  const requiresReason = s.statusValue === "Withdrawn" || s.statusValue === "Transferred";
  const errors = s.statusForm.formState.errors;
  return (
    <SchoolSidePanel
      title="Retirar o cambiar estado"
      subtitle={`${student.studentFullName} · ${student.studentCode}`}
      titleId={s.id + "-status-title"}
      busy={s.busy}
      onClose={s.closeStatus}
      onExitAnimationReady={s.registerStatusExit}
      onSubmit={s.submitStatus}
      submitLabel="Actualizar estado"
    >
      <p className="text-school-small text-school-secondary">
        Estado actual:{" "}
        <strong className="text-school-ink font-semibold">
          {getEnrollmentStatusMeta(student.status).label}
        </strong>
      </p>
      <SchoolFormField
        id={s.id + "-target-status"}
        label="Nuevo estado *"
        error={errors.targetStatus?.message}
      >
        <Select
          id={s.id + "-target-status"}
          aria-label="Nuevo estado"
          value={s.statusValue}
          disabled={s.busy}
          onValueChange={(value) =>
            s.statusForm.setValue(
              "targetStatus",
              value as ChangeEnrollmentStatusFormValues["targetStatus"],
              { shouldValidate: true },
            )
          }
          options={ENROLLMENT_STATUS_OPTIONS.map(({ value, label }) => ({ value, label }))}
        />
      </SchoolFormField>
      <SchoolFormField
        id={s.id + "-status-reason"}
        label={requiresReason ? "Motivo del retiro o traslado *" : "Observación (opcional)"}
        error={errors.reason?.message}
        hint={
          requiresReason
            ? "Obligatorio al retirar o trasladar un estudiante."
            : "Opcional para documentar el cambio en el historial."
        }
      >
        <Input
          id={s.id + "-status-reason"}
          disabled={s.busy}
          aria-invalid={!!errors.reason}
          {...s.statusForm.register("reason")}
        />
      </SchoolFormField>
    </SchoolSidePanel>
  );
}
