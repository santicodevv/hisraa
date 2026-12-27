"use client";

import { Controller } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SchoolFormField } from "../../components/school-form-field";
import { schoolSelectClass } from "../../components/school-ui";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { useEvaluationPolicyForm } from "../hooks/use-evaluation-policy-form";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import type { EvaluationsState } from "../hooks/use-evaluations-workspace";
import styles from "./policies.module.css";

interface EvaluationPolicyFormProps {
  state: EvaluationsState;
  onClose: () => void;
}

export function EvaluationPolicyForm({ state: s, onClose }: EvaluationPolicyFormProps) {
  const { form: f, submit, academicYearField } = useEvaluationPolicyForm(s, onClose);
  const errors = f.formState.errors;
  useUnsavedChanges(f.formState.isDirty);

  return (
    <SchoolSidePanel
      title="Nuevas reglas de calificación"
      subtitle="Define cómo se calificará este año: la nota mínima para aprobar una materia y cómo calcular su final."
      busy={s.isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
      submitLabel="Guardar reglas de calificación"
      className={styles.editorPanel}
    >
      <div className={styles.groupTitle}>Datos generales</div>

      <SchoolFormField
        id="policy-academic-year"
        label="Año escolar *"
        error={errors.academicYearId?.message}
      >
        <select
          id="policy-academic-year"
          className={schoolSelectClass}
          defaultValue={f.getValues("academicYearId")}
          disabled={s.isSubmitting}
          aria-invalid={Boolean(errors.academicYearId)}
          {...academicYearField}
        >
          <option value="">Seleccionar año</option>
          {s.academicYears.map((y) => (
            <option key={y.id} value={y.id}>
              {y.code}
            </option>
          ))}
        </select>
      </SchoolFormField>

      <SchoolFormField id="policy-name" label="Nombre de las reglas *" error={errors.name?.message}>
        <Input
          id="policy-name"
          placeholder="Ej. Reglas de calificación 2026-2027"
          maxLength={150}
          disabled={s.isSubmitting}
          aria-invalid={Boolean(errors.name)}
          autoFocus
          {...f.register("name")}
        />
      </SchoolFormField>

      <SchoolFormField
        id="policy-code"
        label="Código de referencia *"
        error={errors.policyCode?.message}
        hint="Un identificador corto, por ejemplo NOTAS-2026. Usa letras, números y guiones."
      >
        <Input
          id="policy-code"
          placeholder="NOTAS-2026"
          disabled={s.isSubmitting}
          aria-invalid={Boolean(errors.policyCode)}
          {...f.register("policyCode")}
        />
      </SchoolFormField>

      <div className={styles.groupTitle}>Aprobación y cálculo</div>

      <SchoolFormField
        id="policy-min-score"
        label="Nota mínima para aprobar una materia *"
        error={errors.minPassingScore?.message}
        hint="Una final igual o mayor que esta nota aparece como aprobada."
      >
        <Input
          id="policy-min-score"
          type="number"
          min={1}
          max={100}
          disabled={s.isSubmitting}
          defaultValue={f.getValues("minPassingScore")}
          aria-invalid={Boolean(errors.minPassingScore)}
          {...f.register("minPassingScore", { valueAsNumber: true })}
        />
      </SchoolFormField>

      <SchoolFormField
        id="policy-final-calculation"
        label="Cálculo de la nota final *"
        error={errors.finalCalculation?.message}
      >
        <Controller
          name="finalCalculation"
          control={f.control}
          render={({ field }) => (
            <Select
              id="policy-final-calculation"
              name={field.name}
              ref={field.ref}
              value={field.value ?? ""}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              aria-label="Cálculo de la nota final"
              options={[
                {
                  value: "FourPeriodArithmeticMean",
                  label: "Promedio de los cuatro períodos (P1–P4)",
                },
              ]}
              placeholder="Selecciona el cálculo de la final"
              disabled={s.isSubmitting}
              className="w-full"
              aria-invalid={!!errors.finalCalculation}
              aria-describedby={
                errors.finalCalculation ? "policy-final-calculation-error" : undefined
              }
            />
          )}
        />
      </SchoolFormField>

      <p className={styles.notice}>
        Se suman las notas P1, P2, P3 y P4 y se divide entre cuatro. El tutor debe revisar y
        publicar los boletines finales por separado.
      </p>

      <SchoolFormField
        id="policy-notes"
        label="Observaciones"
        error={errors.notes?.message}
        hint="Opcional. Contexto interno sobre estas reglas."
      >
        <textarea
          id="policy-notes"
          className={styles.textarea}
          placeholder="Ej. Acordado con coordinación académica."
          disabled={s.isSubmitting}
          {...f.register("notes")}
        />
      </SchoolFormField>

      <details open={Boolean(errors.versionNumber)} className={styles.advanced}>
        <summary>Versión y revisión administrativa</summary>
        <div className={styles.advancedBody}>
          <p className={styles.advancedText}>
            La versión permite conservar reglas anteriores. Crear una versión nueva puede requerir
            volver a publicar los períodos y revisar el cierre; los boletines ya emitidos no se
            sobrescriben.
          </p>
          <SchoolFormField
            id="policy-version"
            label="Número de versión *"
            error={errors.versionNumber?.message}
          >
            <Input
              id="policy-version"
              type="number"
              min={1}
              disabled={s.isSubmitting}
              defaultValue={f.getValues("versionNumber")}
              {...f.register("versionNumber", { valueAsNumber: true })}
            />
          </SchoolFormField>
          <label className={styles.checkboxRow}>
            <Checkbox
              className="mt-0.5"
              disabled={s.isSubmitting}
              {...f.register("isValidatedWithPilotSchool")}
            />
            <span className={styles.checkboxText}>
              <span>Registrar que estas reglas se revisaron con el colegio piloto</span>
              <span className={styles.hint}>
                Este registro es informativo; no publica notas ni determina la promoción escolar.
              </span>
            </span>
          </label>
        </div>
      </details>
    </SchoolSidePanel>
  );
}
