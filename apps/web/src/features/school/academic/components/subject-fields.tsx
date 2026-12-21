import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useTechnicalHidden } from "../../modules/technical-module-context";
import { SchoolFormField } from "../../components/school-form-field";
import type { AcademicState } from "../hooks/use-academic-workspace";
export function SubjectFields({ state: s }: { state: AcademicState }) {
  const technicalHidden = useTechnicalHidden();
  const f = s.subjectForm,
    e = f.formState.errors;
  return (
    <>
      <SchoolFormField
        id="academic-subject-code"
        label="Código *"
        error={e.code?.message}
        hint="Código curricular, por ejemplo MAT-S4"
      >
        <Input
          id="academic-subject-code"
          autoFocus
          autoComplete="off"
          required
          maxLength={32}
          placeholder="MAT-S4"
          disabled={s.isPending}
          aria-invalid={!!e.code}
          aria-describedby={["academic-subject-code-hint", e.code && "academic-subject-code-error"]
            .filter(Boolean)
            .join(" ")}
          {...f.register("code")}
        />
      </SchoolFormField>
      <SchoolFormField id="academic-subject-name" label="Nombre *" error={e.name?.message}>
        <Input
          id="academic-subject-name"
          autoComplete="off"
          required
          maxLength={120}
          placeholder="Matemática"
          disabled={s.isPending}
          aria-invalid={!!e.name}
          aria-describedby={e.name ? "academic-subject-name-error" : undefined}
          {...f.register("name")}
        />
      </SchoolFormField>
      {!technicalHidden && (
        <label
          className="flex cursor-pointer items-start gap-3"
          htmlFor="academic-subject-technical"
        >
          <Checkbox
            id="academic-subject-technical"
            disabled={s.isPending}
            className="mt-0.5"
            {...f.register("isTechnical")}
          />
          <span className="space-y-0.5">
            <span className="text-school-body block font-medium">Materia técnica</span>
            <span className="text-school-small text-school-secondary block">
              Reprobarla puede hacer repetir el grado si el colegio activa esa regla.
            </span>
          </span>
        </label>
      )}
    </>
  );
}
