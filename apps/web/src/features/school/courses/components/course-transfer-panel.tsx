import { Select } from "@/components/ui/select";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { SchoolFormField } from "../../components/school-form-field";
import { transferTargetLabel, type CourseTransferTargetDto } from "../schemas/course-schemas";
import type { CourseStudentActionsState } from "../hooks/use-course-student-actions";

export function CourseTransferPanel({
  targets,
  state: s,
}: {
  targets: readonly CourseTransferTargetDto[];
  state: CourseStudentActionsState;
}) {
  const student = s.transferTarget;
  if (!student) return null;
  return (
    <SchoolSidePanel
      title="Trasladar de curso"
      subtitle={`${student.studentFullName} · ${student.studentCode}`}
      titleId={s.id + "-transfer-title"}
      busy={s.busy}
      onClose={s.closeTransfer}
      onExitAnimationReady={s.registerTransferExit}
      onSubmit={(event) => {
        event.preventDefault();
        void s.submitTransfer();
      }}
      submitLabel="Trasladar"
    >
      <SchoolFormField
        id={s.id + "-transfer-target"}
        label="Curso de destino *"
        error={s.targetError}
        hint="Solo se muestran cursos del mismo año con cupos."
      >
        <Select
          id={s.id + "-transfer-target"}
          aria-label="Curso de destino"
          placeholder="Elegir curso"
          value={s.targetSectionId}
          disabled={s.busy}
          aria-invalid={!!s.targetError}
          onValueChange={s.setTargetSectionId}
          options={targets.map((target) => ({
            value: target.sectionId,
            label: transferTargetLabel(target),
            disabled: target.capacity - target.activeCount <= 0,
          }))}
        />
      </SchoolFormField>
    </SchoolSidePanel>
  );
}
