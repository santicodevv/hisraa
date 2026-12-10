import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useStudentOverlay } from "../hooks/use-student-overlay";
import { useSchoolPanelMotion } from "../../hooks/use-school-panel-motion";
import type { ReturnTypeOfStudents } from "../hooks/use-students-workspace";
import styles from "./student-confirmation.module.css";

export function StudentConfirmation({ state: s }: { state: ReturnTypeOfStudents }) {
  const ref = useStudentOverlay(true);
  const { closing, requestClose } = useSchoolPanelMotion(
    ref,
    true,
    s.closeConfirmation,
    s.isPending,
    s.registerConfirmationExit,
  );
  const action = s.confirmation;
  if (!action) return null;
  const withdraw = action.kind === "withdraw";
  const unlink = action.kind === "unlink-guardian";
  const label = unlink
    ? "Desvincular responsable"
    : withdraw
      ? "Retirar matrícula"
      : action.kind === "student" && action.active
        ? "Desactivar expediente"
        : "Activar expediente";
  return (
    <Dialog
      ref={ref}
      className={styles.modal}
      data-closing={closing || undefined}
      aria-labelledby="student-confirm-title"
      aria-describedby="student-confirm-detail"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
    >
      <div className="space-y-5" inert={closing} aria-busy={s.isPending || closing}>
        <h2 id="student-confirm-title" className="text-school-section">
          {label}
        </h2>
        <p className="text-school-body font-semibold">
          {action.name}
          {s.confirmationContext ? ` · ${s.confirmationContext}` : ""}
        </p>
        <p
          id="student-confirm-detail"
          className="text-school-button text-school-secondary leading-5.5"
        >
          {unlink
            ? "Se quitará el vínculo y las autorizaciones de este responsable para este estudiante. Su registro y sus vínculos con otros estudiantes se conservan. Podrás volver a vincularlo cuando lo necesites."
            : withdraw
              ? "El estudiante dejará de aparecer al pasar lista y registrar notas en esta sección. El historial de la matrícula se conserva."
              : action.kind === "student" && action.active
                ? "El expediente se conservará con sus responsables e historial. Mientras esté inactivo, no podrás registrar nuevas matrículas."
                : "El expediente volverá a estar habilitado para registrar nuevas matrículas."}
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="outline" disabled={s.isPending || closing} onClick={requestClose}>
            Cancelar
          </Button>
          <Button
            variant={withdraw || unlink ? "destructive" : "default"}
            disabled={s.isPending || closing}
            onClick={s.confirmAction}
          >
            {s.isPending ? (unlink ? "Desvinculando…" : "Guardando…") : label}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
