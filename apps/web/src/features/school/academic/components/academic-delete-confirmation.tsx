import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useSchoolDialog } from "../../hooks/use-school-dialog";
import type { AcademicDeletionState } from "../hooks/use-academic-deletion";
import { academicDeletionCopy } from "../schemas/academic-deletion";

export function AcademicDeleteConfirmation({ deletion: d }: { deletion: AcademicDeletionState }) {
  const ref = useSchoolDialog(true);
  if (!d.target) return null;
  const copy = academicDeletionCopy(d.target);
  return (
    <Dialog
      ref={ref}
      aria-labelledby="academic-delete-title"
      aria-describedby="academic-delete-description"
      onCancel={(event) => {
        event.preventDefault();
        d.cancel();
      }}
    >
      <div className="space-y-5" aria-busy={d.isDeleting}>
        <h2 className="text-school-section" id="academic-delete-title">
          {copy.title}
        </h2>
        <p
          className="text-school-button text-school-secondary leading-5.5"
          id="academic-delete-description"
        >
          {copy.description}
        </p>
        {d.error && (
          <p role="alert" className="text-school-small text-school-error font-medium">
            {d.error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button variant="outline" disabled={d.isDeleting} onClick={d.cancel}>
            {d.error ? "Cerrar" : "Cancelar"}
          </Button>
          {!d.error && (
            <Button variant="destructive" disabled={d.isDeleting} onClick={d.confirm}>
              {d.isDeleting ? copy.pending : copy.confirm}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
