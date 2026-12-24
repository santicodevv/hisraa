"use client";
import { useEnrollmentTechnicalEditor } from "../../technical-tracks/hooks/use-enrollment-technical-editor";
import {
  TechnicalTrackSelect,
  technicalAvailabilityHint,
} from "../../technical-tracks/components/technical-track-select";
import { lacksTechnicalTrack } from "../../technical-tracks/schemas/technical-enrollment-schemas";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import type { StudentEnrollmentDto } from "@/lib/api/types";
import styles from "./students.module.css";

/**
 * Técnica de una matrícula en la ficha del estudiante. No renderiza nada con el módulo oculto ni
 * en grados que no exigen técnica. Con `canEdit` permite asignar, cambiar o quitar la técnica.
 */
export function EnrollmentTechnicalTrack({
  enrollment,
  gradeLevelId,
  canEdit,
  csrfToken,
  onChanged,
}: {
  enrollment: StudentEnrollmentDto;
  gradeLevelId: string | null;
  canEdit: boolean;
  csrfToken: string;
  onChanged: () => void | Promise<void>;
}) {
  const hidden = useTechnicalHidden();
  const editor = useEnrollmentTechnicalEditor({
    enrollmentId: enrollment.id,
    academicYearId: enrollment.academicYearId,
    gradeLevelId,
    currentTrackId: enrollment.technicalTrackId ?? null,
    csrfToken,
    onChanged,
  });
  if (hidden || !(enrollment.requiresTechnicalTrack || enrollment.technicalTrackId)) return null;

  const missing = lacksTechnicalTrack(enrollment);
  const editable =
    canEdit && enrollment.status !== "Withdrawn" && enrollment.status !== "Transferred";
  return (
    <div className="grid gap-2">
      <ul className={styles.chipRow} aria-label="Técnica de la matrícula">
        <li className={styles.infoChip} data-tone={missing ? "warning" : "section"}>
          {enrollment.technicalTrackName
            ? `Técnica: ${enrollment.technicalTrackName}`
            : missing
              ? "Sin técnica registrada"
              : "Sin técnica"}
        </li>
        {editable && !editor.open && (
          <li>
            <button
              type="button"
              className={styles.cardActionBtn}
              onClick={editor.show}
              aria-label={`${enrollment.technicalTrackId ? "Cambiar" : "Asignar"} técnica de ${enrollment.academicYearCode}`}
            >
              {enrollment.technicalTrackId ? "Cambiar técnica" : "Asignar técnica"}
            </button>
          </li>
        )}
      </ul>
      {editable && editor.open && (
        <div className="animate-fade-in-up grid max-w-md gap-2">
          <TechnicalTrackSelect
            value={editor.draft}
            onValueChange={editor.setDraft}
            availability={editor.availability}
            currentTrackId={enrollment.technicalTrackId ?? null}
            disabled={editor.pending}
            ariaLabel={`Técnica de la matrícula ${enrollment.academicYearCode}`}
            ariaDescribedBy={`technical-hint-${enrollment.id}`}
          />
          <p
            id={`technical-hint-${enrollment.id}`}
            className="text-school-label text-school-secondary"
          >
            {technicalAvailabilityHint(editor.availability.status)}
          </p>
          <div
            className={`${styles.cardActionGroup} justify-self-start`}
            role="group"
            aria-label="Acciones de la técnica"
          >
            <button
              type="button"
              className={styles.cardActionBtn}
              disabled={editor.pending || !editor.canSave}
              onClick={editor.save}
            >
              {editor.pending ? "Guardando…" : "Guardar"}
            </button>
            {enrollment.technicalTrackId && (
              <button
                type="button"
                className={styles.cardActionBtn}
                data-danger="true"
                disabled={editor.pending}
                onClick={editor.remove}
              >
                Quitar técnica
              </button>
            )}
            <button
              type="button"
              className={styles.cardActionBtn}
              disabled={editor.pending}
              onClick={editor.close}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
