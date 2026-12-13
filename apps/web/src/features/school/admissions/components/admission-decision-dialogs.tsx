import { ProblemAlert } from "@/components/api/problem-alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSchoolDialog } from "../../hooks/use-school-dialog";
import { useSchoolPanelMotion } from "../../hooks/use-school-panel-motion";
import { StudentFormField } from "../../students/components/student-form-field";
import type { AdmissionsWorkspaceState } from "../hooks/use-admissions-workspace";
import styles from "./admissions.module.css";

export function AdmissionAcceptDialog({ state: s }: { state: AdmissionsWorkspaceState }) {
  const ref = useSchoolDialog(true);
  const { closing, requestClose } = useSchoolPanelMotion(
    ref,
    true,
    s.closeAccept,
    s.isPending,
    s.registerAcceptExit,
  );
  const target = s.acceptTarget;
  if (!target) return null;
  const error = s.acceptForm.formState.errors.studentCode?.message;
  return (
    <Dialog
      ref={ref}
      className={styles.modal}
      data-closing={closing || undefined}
      aria-labelledby="admission-accept-title"
      aria-describedby="admission-accept-detail"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <form
        noValidate
        className="space-y-5"
        inert={closing}
        aria-busy={s.isPending || closing}
        onSubmit={s.submitAccept}
      >
        <h2 id="admission-accept-title" className="text-school-section">
          Aceptar solicitud
        </h2>
        <p className="text-school-body font-semibold">{target.fullName}</p>
        <p
          id="admission-accept-detail"
          className="text-school-button text-school-secondary leading-5.5"
        >
          Se creará el expediente del estudiante y se registrará y vinculará a{" "}
          {target.guardianFullName} como tutor principal.
        </p>
        {s.formProblem && <ProblemAlert problem={s.formProblem} />}
        <StudentFormField id="admission-studentCode" label="Código de expediente *" error={error}>
          <Input
            id="admission-studentCode"
            autoFocus
            autoComplete="off"
            placeholder="EST-2026-001"
            aria-invalid={!!error}
            disabled={s.isPending}
            {...s.acceptForm.register("studentCode")}
          />
        </StudentFormField>
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={s.isPending || closing}
            onClick={requestClose}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={s.isPending || closing}>
            {s.isPending ? "Creando expediente…" : "Aceptar y crear expediente"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function AdmissionRejectDialog({ state: s }: { state: AdmissionsWorkspaceState }) {
  const ref = useSchoolDialog(true);
  const { closing, requestClose } = useSchoolPanelMotion(
    ref,
    true,
    s.closeReject,
    s.isPending,
    s.registerRejectExit,
  );
  const target = s.rejectTarget;
  if (!target) return null;
  const error = s.rejectForm.formState.errors.reason?.message;
  return (
    <Dialog
      ref={ref}
      className={styles.modal}
      data-closing={closing || undefined}
      aria-labelledby="admission-reject-title"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <form
        noValidate
        className="space-y-5"
        inert={closing}
        aria-busy={s.isPending || closing}
        onSubmit={s.submitReject}
      >
        <h2 id="admission-reject-title" className="text-school-section">
          Rechazar solicitud
        </h2>
        <p className="text-school-body font-semibold">{target.fullName}</p>
        {s.formProblem && <ProblemAlert problem={s.formProblem} />}
        <StudentFormField
          id="admission-reason"
          label="Motivo *"
          error={error}
          hint="Quedará registrado en la solicitud."
        >
          <textarea
            id="admission-reason"
            autoFocus
            className={styles.textarea}
            placeholder="Ej. No hay cupos disponibles en el grado solicitado."
            aria-invalid={!!error}
            disabled={s.isPending}
            {...s.rejectForm.register("reason")}
          />
        </StudentFormField>
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={s.isPending || closing}
            onClick={requestClose}
          >
            Cancelar
          </Button>
          <Button type="submit" variant="destructive" disabled={s.isPending || closing}>
            {s.isPending ? "Rechazando…" : "Rechazar solicitud"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
