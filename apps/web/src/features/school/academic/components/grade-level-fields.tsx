import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Controller } from "react-hook-form";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { SchoolFormField } from "../../components/school-form-field";
import {
  EDUCATIONAL_STAGE_OPTIONS,
  GRADE_CYCLE_OPTIONS,
  SECONDARY_SECOND_CYCLE_MODALITIES,
  getEducationalStageMeta,
} from "../schemas/academic-schemas";
import type { AcademicState } from "../hooks/use-academic-workspace";
import styles from "./academic.module.css";
export function GradeLevelFields({ state: s }: { state: AcademicState }) {
  const technicalHidden = useTechnicalHidden();
  const f = s.gradeForm,
    e = f.formState.errors;
  return (
    <>
      <SchoolFormField
        id="academic-grade-stage"
        label="Nivel educativo *"
        error={e.stage?.message}
        hint={s.gradeStage ? getEducationalStageMeta(s.gradeStage).minerdNote : undefined}
      >
        <Controller
          name="stage"
          control={f.control}
          render={({ field }) => (
            <Select
              id="academic-grade-stage"
              name={field.name}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              options={EDUCATIONAL_STAGE_OPTIONS}
              placeholder="Selecciona un nivel"
              aria-label="Nivel educativo"
              disabled={s.isPending}
              aria-invalid={!!e.stage}
              aria-describedby={
                [
                  s.gradeStage && "academic-grade-stage-hint",
                  e.stage && "academic-grade-stage-error",
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            />
          )}
        />
      </SchoolFormField>
      <div className={styles.fieldGrid}>
        <SchoolFormField
          id="academic-grade-number"
          label="Número de grado *"
          error={e.officialGradeNumber?.message}
        >
          <Input
            id="academic-grade-number"
            type="number"
            min={1}
            max={12}
            placeholder="1 a 12"
            disabled={s.isPending}
            aria-invalid={!!e.officialGradeNumber}
            aria-describedby={e.officialGradeNumber ? "academic-grade-number-error" : undefined}
            {...f.register("officialGradeNumber", { valueAsNumber: true })}
          />
        </SchoolFormField>
        <SchoolFormField id="academic-grade-code" label="Código *" error={e.code?.message}>
          <Input
            id="academic-grade-code"
            placeholder="P1"
            disabled={s.isPending}
            aria-invalid={!!e.code}
            aria-describedby={e.code ? "academic-grade-code-error" : undefined}
            {...f.register("code")}
          />
        </SchoolFormField>
      </div>
      <SchoolFormField
        id="academic-grade-name"
        label="Nombre oficial *"
        error={e.displayName?.message}
      >
        <Input
          id="academic-grade-name"
          placeholder="1.º de Primaria"
          disabled={s.isPending}
          aria-invalid={!!e.displayName}
          aria-describedby={e.displayName ? "academic-grade-name-error" : undefined}
          {...f.register("displayName")}
        />
      </SchoolFormField>
      <div className={styles.fieldGrid}>
        <SchoolFormField id="academic-grade-cycle" label="Ciclo" error={e.cycle?.message}>
          <Controller
            name="cycle"
            control={f.control}
            render={({ field }) => (
              <Select
                id="academic-grade-cycle"
                name={field.name}
                ref={field.ref}
                value={field.value ?? "FirstCycle"}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                options={GRADE_CYCLE_OPTIONS}
                placeholder="Selecciona un ciclo"
                aria-label="Ciclo educativo"
                disabled={s.isPending}
                aria-invalid={!!e.cycle}
                aria-describedby={e.cycle ? "academic-grade-cycle-error" : undefined}
              />
            )}
          />
        </SchoolFormField>
        {!technicalHidden && s.gradeStage === "Secondary" && s.gradeCycle === "SecondCycle" && (
          <SchoolFormField
            id="academic-grade-modality"
            label="Modalidad"
            error={e.modality?.message}
          >
            <Controller
              name="modality"
              control={f.control}
              render={({ field }) => (
                <Select
                  id="academic-grade-modality"
                  name={field.name}
                  ref={field.ref}
                  value={field.value && field.value !== "General" ? field.value : "Academic"}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={SECONDARY_SECOND_CYCLE_MODALITIES}
                  placeholder="Selecciona una modalidad"
                  aria-label="Modalidad de Secundaria"
                  disabled={s.isPending}
                  aria-invalid={!!e.modality}
                  aria-describedby={e.modality ? "academic-grade-modality-error" : undefined}
                />
              )}
            />
          </SchoolFormField>
        )}
      </div>
    </>
  );
}
