import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Controller } from "react-hook-form";
import { SchoolFormField } from "../../components/school-form-field";
import type { AcademicState } from "../hooks/use-academic-workspace";
import styles from "./academic.module.css";
export function AcademicYearFields({ state: s }: { state: AcademicState }) {
  const f = s.yearForm,
    e = f.formState.errors;
  return (
    <>
      <SchoolFormField id="academic-year-code" label="Código *" error={e.code?.message}>
        <Input
          id="academic-year-code"
          placeholder="2026-2027"
          disabled={s.isPending}
          aria-invalid={!!e.code}
          aria-describedby={e.code ? "academic-year-code-error" : undefined}
          {...f.register("code")}
        />
      </SchoolFormField>
      <SchoolFormField id="academic-year-name" label="Nombre *" error={e.name?.message}>
        <Input
          id="academic-year-name"
          placeholder="Año escolar 2026-2027"
          disabled={s.isPending}
          aria-invalid={!!e.name}
          aria-describedby={e.name ? "academic-year-name-error" : undefined}
          {...f.register("name")}
        />
      </SchoolFormField>
      <div className={styles.fieldGrid}>
        {(["startDate", "endDate"] as const).map((name, index) => {
          const id = "academic-year-" + name;
          return (
            <SchoolFormField
              key={name}
              id={id}
              label={index ? "Fecha de cierre *" : "Fecha de inicio *"}
              error={e[name]?.message}
            >
              <Controller
                name={name}
                control={f.control}
                render={({ field }) => (
                  <DatePicker
                    id={id}
                    name={field.name}
                    ref={field.ref}
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    aria-label={index ? "Fecha de cierre" : "Fecha de inicio"}
                    placeholder="Selecciona una fecha"
                    required
                    disabled={s.isPending}
                    aria-invalid={!!e[name]}
                    aria-describedby={e[name] ? id + "-error" : undefined}
                  />
                )}
              />
            </SchoolFormField>
          );
        })}
      </div>
    </>
  );
}
