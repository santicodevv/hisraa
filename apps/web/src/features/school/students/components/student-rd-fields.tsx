import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { Controller, type FieldErrors, type UseFormReturn } from "react-hook-form";
import { StudentFormField } from "./student-form-field";
import {
  BIOLOGICAL_SEX_OPTIONS,
  type CreateStudentFormValues,
  type UpdateStudentFormValues,
} from "../schemas/students-schemas";

type StudentProfileFormValues = UpdateStudentFormValues & { studentCode?: string };

export function StudentProfileFields({
  form,
  busy,
  showCode = false,
}: {
  form: UseFormReturn<CreateStudentFormValues> | UseFormReturn<UpdateStudentFormValues>;
  busy: boolean;
  showCode?: boolean;
}) {
  const f = form as UseFormReturn<StudentProfileFormValues>;
  const errors = f.formState.errors as FieldErrors<StudentProfileFormValues>;
  return (
    <>
      {showCode && (
        <StudentFormField
          id="student-code"
          label="Código de expediente *"
          error={errors.studentCode?.message}
        >
          <Input
            id="student-code"
            autoFocus
            autoComplete="off"
            placeholder="Código del expediente"
            aria-invalid={!!errors.studentCode}
            aria-describedby={errors.studentCode ? "student-code-error" : undefined}
            disabled={busy}
            {...f.register("studentCode")}
          />
        </StudentFormField>
      )}
      <div className="grid grid-cols-2 gap-4">
        <StudentFormField
          id="student-firstName"
          label="Nombres *"
          error={errors.firstName?.message}
        >
          <Input
            id="student-firstName"
            autoFocus={!showCode}
            autoComplete="given-name"
            aria-invalid={!!errors.firstName}
            aria-describedby={errors.firstName ? "student-firstName-error" : undefined}
            disabled={busy}
            {...f.register("firstName")}
          />
        </StudentFormField>
        <StudentFormField
          id="student-lastName"
          label="Apellidos *"
          error={errors.lastName?.message}
        >
          <Input
            id="student-lastName"
            autoComplete="family-name"
            aria-invalid={!!errors.lastName}
            aria-describedby={errors.lastName ? "student-lastName-error" : undefined}
            disabled={busy}
            {...f.register("lastName")}
          />
        </StudentFormField>
      </div>
      <StudentFormField
        id="student-birthDate"
        label="Fecha de nacimiento *"
        error={errors.birthDate?.message}
      >
        <Controller
          name="birthDate"
          control={f.control}
          render={({ field }) => (
            <DatePicker
              id="student-birthDate"
              name={field.name}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              aria-label="Fecha de nacimiento"
              placeholder="Selecciona la fecha de nacimiento"
              min="1995-01-01"
              required
              aria-invalid={!!errors.birthDate}
              aria-describedby={errors.birthDate ? "student-birthDate-error" : undefined}
              disabled={busy}
            />
          )}
        />
      </StudentFormField>
      <StudentFormField
        id="student-sigerd"
        label="Identificador SIGERD (opcional)"
        hint="Si el estudiante ya tiene uno asignado."
        error={errors.sigerdExternalId?.message}
      >
        <Input
          id="student-sigerd"
          aria-invalid={!!errors.sigerdExternalId}
          aria-describedby={
            errors.sigerdExternalId ? "student-sigerd-error" : "student-sigerd-hint"
          }
          disabled={busy}
          {...f.register("sigerdExternalId")}
        />
      </StudentFormField>

      <fieldset className="border-school-border space-y-4 border-t pt-4">
        <legend className="text-school-label text-school-secondary font-semibold">
          Datos personales y registro civil (opcional)
        </legend>
        <div className="grid grid-cols-2 gap-4">
          <StudentFormField id="student-sex" label="Sexo" error={errors.sex?.message}>
            <Controller
              name="sex"
              control={f.control}
              render={({ field }) => (
                <Select
                  id="student-sex"
                  name={field.name}
                  ref={field.ref}
                  value={field.value ?? "Unspecified"}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={BIOLOGICAL_SEX_OPTIONS}
                  aria-label="Sexo"
                  disabled={busy}
                />
              )}
            />
          </StudentFormField>
          <StudentFormField
            id="student-nationality"
            label="Nacionalidad"
            error={errors.nationality?.message}
          >
            <Input
              id="student-nationality"
              placeholder="Dominicana"
              disabled={busy}
              {...f.register("nationality")}
            />
          </StudentFormField>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <StudentFormField
            id="student-birthPlace"
            label="Lugar de nacimiento"
            error={errors.birthPlace?.message}
          >
            <Input
              id="student-birthPlace"
              placeholder="Santo Domingo"
              disabled={busy}
              {...f.register("birthPlace")}
            />
          </StudentFormField>
          <StudentFormField
            id="student-nationalIdNumber"
            label="Cédula o NUI"
            error={errors.nationalIdNumber?.message}
          >
            <Input
              id="student-nationalIdNumber"
              placeholder="001-0000000-0"
              disabled={busy}
              {...f.register("nationalIdNumber")}
            />
          </StudentFormField>
        </div>
        <StudentFormField
          id="student-birthCertificateReference"
          label="Referencia de acta de nacimiento"
          hint="Libro, folio y acta de oficialía (si aplica)."
          error={errors.birthCertificateReference?.message}
        >
          <Input
            id="student-birthCertificateReference"
            placeholder="Libro 0012, Folio 045, Acta 0198"
            disabled={busy}
            {...f.register("birthCertificateReference")}
          />
        </StudentFormField>
      </fieldset>

      <fieldset className="border-school-border space-y-4 border-t pt-4">
        <legend className="text-school-label text-school-secondary font-semibold">
          Dirección residencial RD (opcional)
        </legend>
        <div className="grid grid-cols-2 gap-4">
          <StudentFormField
            id="student-province"
            label="Provincia"
            error={errors.province?.message}
          >
            <Input
              id="student-province"
              placeholder="Distrito Nacional"
              disabled={busy}
              {...f.register("province")}
            />
          </StudentFormField>
          <StudentFormField
            id="student-municipality"
            label="Municipio"
            error={errors.municipality?.message}
          >
            <Input
              id="student-municipality"
              placeholder="Santo Domingo Este"
              disabled={busy}
              {...f.register("municipality")}
            />
          </StudentFormField>
        </div>
        <StudentFormField id="student-sector" label="Sector" error={errors.sector?.message}>
          <Input
            id="student-sector"
            placeholder="Piantini, Gazcue, Los Mina…"
            disabled={busy}
            {...f.register("sector")}
          />
        </StudentFormField>
        <StudentFormField
          id="student-streetAddress"
          label="Calle y número"
          error={errors.streetAddress?.message}
        >
          <Input
            id="student-streetAddress"
            placeholder="Calle, número, edificio o referencia"
            disabled={busy}
            {...f.register("streetAddress")}
          />
        </StudentFormField>
      </fieldset>
    </>
  );
}
