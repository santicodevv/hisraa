import { ActionDialog } from "@/components/shared/action-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { SchoolFormField } from "../../components/school-form-field";
import type { TeacherGradingState } from "../hooks/use-teacher-grading";

export function GradingActions({ state: s }: { state: TeacherGradingState }) {
  return (
    <>
      <ActionDialog
        open={s.action === "publish"}
        title={`Publicar ${s.period}`}
        busy={s.busy}
        onClose={s.closeAction}
      >
        <p className="text-school-small text-school-secondary">
          Se publicarán las calificaciones guardadas de todos los estudiantes de esta materia y
          sección. El período quedará cerrado; cualquier corrección requiere un motivo y una nueva
          versión.
        </p>
        <p className="text-school-small text-school-secondary mt-3">
          Publicar los cuatro períodos permite calcular la final. El docente tutor debe revisar y
          publicar las boletas finales por separado.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" disabled={s.busy} onClick={s.closeAction}>
            Cancelar
          </Button>
          <Button
            disabled={s.busy || !s.workspace?.canPublish || !!s.dirtyCount}
            onClick={() => void s.publish()}
          >
            {s.busy ? "Publicando…" : `Publicar ${s.period}`}
          </Button>
        </div>
      </ActionDialog>
      {s.action === "reopen" && (
        <SchoolSidePanel
          title={`Corregir ${s.period}`}
          subtitle="La corrección genera una nueva versión del período"
          busy={s.busy}
          onClose={s.closeAction}
          onSubmit={s.submitCorrection}
          submitLabel="Abrir para corrección"
        >
          <p className="text-school-small text-school-secondary">
            Las versiones publicadas se conservan. Al corregir las notas deberá actualizarse la
            revisión final de la sección.
          </p>
          <SchoolFormField
            id="grading-correction-reason"
            label="Motivo de la corrección *"
            error={s.correctionForm.formState.errors.reason?.message}
          >
            <Input
              id="grading-correction-reason"
              maxLength={400}
              disabled={s.busy}
              aria-invalid={!!s.correctionForm.formState.errors.reason}
              aria-describedby={
                s.correctionForm.formState.errors.reason
                  ? "grading-correction-reason-error"
                  : undefined
              }
              {...s.correctionForm.register("reason")}
            />
          </SchoolFormField>
        </SchoolSidePanel>
      )}
    </>
  );
}
