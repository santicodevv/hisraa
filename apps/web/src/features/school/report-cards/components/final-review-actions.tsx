import { ActionDialog } from "@/components/shared/action-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SchoolFormField } from "../../components/school-form-field";
import type { FinalReviewState } from "../hooks/use-final-review";

export function FinalReviewActions({ state: s }: { state: FinalReviewState }) {
  if (!s.canReview) return null;
  return (
    <>
      <ActionDialog
        open={s.action === "approve"}
        title="Aprobar revisión final"
        busy={s.busy}
        onClose={s.closeAction}
      >
        <p className="text-school-small text-school-secondary">
          Aprobarás las finales de todos los estudiantes de esta sección, incluidas las demás
          páginas. Se conservará la versión de las publicaciones revisadas.
        </p>
        <p className="text-school-small text-school-secondary mt-3">
          Aprobar no publica las boletas. Una corrección posterior de un período exige una nueva
          revisión.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" disabled={s.busy} onClick={s.closeAction}>
            Cancelar
          </Button>
          <Button disabled={s.busy || !s.workspace?.canApprove} onClick={() => void s.approve()}>
            {s.busy ? "Aprobando…" : "Aprobar toda la sección"}
          </Button>
        </div>
      </ActionDialog>
      <ActionDialog
        open={s.action === "publish"}
        title={s.snapshots.length ? "Publicar rectificación final" : "Publicar boletas finales"}
        busy={s.busy}
        onClose={s.closeAction}
      >
        <form onSubmit={s.submitPublication} className="space-y-5" noValidate>
          <p className="text-school-small text-school-secondary">
            Se emitirán las boletas finales de los {s.students.length} estudiantes de la sección. La
            publicación es una acción separada de la revisión y conserva versiones históricas.
          </p>
          {s.snapshots.length > 0 && (
            <SchoolFormField
              id="final-correction-reason"
              label="Motivo de rectificación *"
              error={s.publicationForm.formState.errors.correctionReason?.message}
            >
              <Input
                id="final-correction-reason"
                maxLength={400}
                disabled={s.busy}
                aria-invalid={!!s.publicationForm.formState.errors.correctionReason}
                aria-describedby={
                  s.publicationForm.formState.errors.correctionReason
                    ? "final-correction-reason-error"
                    : undefined
                }
                {...s.publicationForm.register("correctionReason")}
              />
            </SchoolFormField>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="outline" disabled={s.busy} onClick={s.closeAction}>
              Cancelar
            </Button>
            <Button type="submit" disabled={s.busy || !s.workspace?.canPublish}>
              {s.busy ? "Publicando…" : "Publicar finales"}
            </Button>
          </div>
        </form>
      </ActionDialog>
    </>
  );
}
