import { ActionDialog } from "@/components/shared/action-dialog";
import type { TeacherGradingState } from "../hooks/use-teacher-grading";
import styles from "./grading-notebook.module.css";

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
          Se publicarán las calificaciones guardadas de todos los estudiantes de{" "}
          {s.workspace?.selectedSectionId ? "esta materia y sección" : "esta clase"}. El período
          quedará cerrado y sus notas ya no se podrán editar.
        </p>
        <p className="text-school-small text-school-secondary mt-3">
          {s.period === "P4"
            ? "Con P4 quedan publicados los cuatro períodos y se calcula la final. El docente tutor debe revisar y publicar las boletas finales por separado."
            : `Al publicar ${s.period} se habilita el siguiente período para calificar.`}
        </p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            className={styles.secondaryAction}
            disabled={s.busy}
            onClick={s.closeAction}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={styles.primaryAction}
            disabled={s.busy || !s.workspace?.canPublish || !!s.dirtyCount}
            onClick={() => void s.publish()}
          >
            {s.busy ? "Publicando…" : `Publicar ${s.period}`}
          </button>
        </div>
      </ActionDialog>
    </>
  );
}
