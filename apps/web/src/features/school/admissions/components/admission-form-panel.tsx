import { Controller } from "react-hook-form";
import { ProblemAlert } from "@/components/api/problem-alert";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StudentFormField } from "../../students/components/student-form-field";
import { StudentSidePanel } from "../../students/components/student-side-panel";
import { BIOLOGICAL_SEX_OPTIONS } from "../../students/schemas/students-schemas";
import type { AdmissionsWorkspaceState } from "../hooks/use-admissions-workspace";
import styles from "./admissions.module.css";

export function AdmissionFormPanel({ state: s }: { state: AdmissionsWorkspaceState }) {
  const panel = s.panel;
  if (!panel) return null;
  const editing = panel.mode === "edit";
  const form = s.admissionForm;
  const errors = form.formState.errors;
  const busy = s.isPending;
  const yearOptions = s.academicYears
    .filter((year) => !year.isClosed || year.id === form.getValues("academicYearId"))
    .map((year) => ({ value: year.id, label: `${year.code} · ${year.name}` }));
  const gradeOptions = s.gradeLevels.map((grade) => ({
    value: grade.id,
    label: grade.displayName,
  }));
  return (
    <StudentSidePanel
      titleId="admission-panel-title"
      title={editing ? "Editar solicitud" : "Nueva solicitud"}
      subtitle={editing ? panel.admission.fullName : "Estudiante nuevo"}
      busy={busy}
      onClose={s.closePanel}
      onExitAnimationReady={s.registerPanelExit}
      onSubmit={s.submitAdmission}
      submitLabel={editing ? "Guardar cambios" : "Registrar solicitud"}
    >
      {s.formProblem && <ProblemAlert problem={s.formProblem} />}

      <fieldset className="space-y-4">
        <legend className={styles.sectionTitle}>Grado solicitado</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StudentFormField
            id="admission-year"
            label="Año escolar *"
            error={errors.academicYearId?.message}
          >
            <Controller
              name="academicYearId"
              control={form.control}
              render={({ field }) => (
                <Select
                  id="admission-year"
                  name={field.name}
                  ref={field.ref}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={yearOptions}
                  placeholder="Selecciona el año"
                  aria-label="Año escolar"
                  aria-invalid={!!errors.academicYearId}
                  disabled={busy}
                  className="w-full"
                />
              )}
            />
          </StudentFormField>
          <StudentFormField
            id="admission-grade"
            label="Grado *"
            error={errors.requestedGradeLevelId?.message}
          >
            <Controller
              name="requestedGradeLevelId"
              control={form.control}
              render={({ field }) => (
                <Select
                  id="admission-grade"
                  name={field.name}
                  ref={field.ref}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={gradeOptions}
                  searchable
                  searchPlaceholder="Buscar grado…"
                  placeholder="Selecciona el grado"
                  aria-label="Grado solicitado"
                  aria-invalid={!!errors.requestedGradeLevelId}
                  disabled={busy}
                  className="w-full"
                />
              )}
            />
          </StudentFormField>
        </div>
      </fieldset>

      <fieldset className="border-school-border space-y-4 border-t pt-4">
        <legend className={styles.sectionTitle}>Datos del estudiante</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StudentFormField
            id="admission-firstName"
            label="Nombres *"
            error={errors.firstName?.message}
          >
            <Input
              id="admission-firstName"
              autoComplete="off"
              aria-invalid={!!errors.firstName}
              disabled={busy}
              {...form.register("firstName")}
            />
          </StudentFormField>
          <StudentFormField
            id="admission-lastName"
            label="Apellidos *"
            error={errors.lastName?.message}
          >
            <Input
              id="admission-lastName"
              autoComplete="off"
              aria-invalid={!!errors.lastName}
              disabled={busy}
              {...form.register("lastName")}
            />
          </StudentFormField>
        </div>
        <StudentFormField
          id="admission-birthDate"
          label="Fecha de nacimiento *"
          error={errors.birthDate?.message}
        >
          <Controller
            name="birthDate"
            control={form.control}
            render={({ field }) => (
              <DatePicker
                id="admission-birthDate"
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
                disabled={busy}
              />
            )}
          />
        </StudentFormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StudentFormField id="admission-sex" label="Sexo" error={errors.sex?.message}>
            <Controller
              name="sex"
              control={form.control}
              render={({ field }) => (
                <Select
                  id="admission-sex"
                  name={field.name}
                  ref={field.ref}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={BIOLOGICAL_SEX_OPTIONS}
                  aria-label="Sexo"
                  disabled={busy}
                  className="w-full"
                />
              )}
            />
          </StudentFormField>
          <StudentFormField
            id="admission-nationality"
            label="Nacionalidad"
            error={errors.nationality?.message}
          >
            <Input
              id="admission-nationality"
              placeholder="Dominicana"
              disabled={busy}
              {...form.register("nationality")}
            />
          </StudentFormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StudentFormField
            id="admission-birthPlace"
            label="Lugar de nacimiento"
            error={errors.birthPlace?.message}
          >
            <Input
              id="admission-birthPlace"
              placeholder="Santo Domingo"
              disabled={busy}
              {...form.register("birthPlace")}
            />
          </StudentFormField>
          <StudentFormField
            id="admission-nationalId"
            label="Cédula o NUI"
            error={errors.nationalIdNumber?.message}
          >
            <Input
              id="admission-nationalId"
              placeholder="001-0000000-0"
              disabled={busy}
              {...form.register("nationalIdNumber")}
            />
          </StudentFormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StudentFormField
            id="admission-province"
            label="Provincia"
            error={errors.province?.message}
          >
            <Input
              id="admission-province"
              placeholder="Distrito Nacional"
              disabled={busy}
              {...form.register("province")}
            />
          </StudentFormField>
          <StudentFormField
            id="admission-municipality"
            label="Municipio"
            error={errors.municipality?.message}
          >
            <Input
              id="admission-municipality"
              placeholder="Santo Domingo Este"
              disabled={busy}
              {...form.register("municipality")}
            />
          </StudentFormField>
        </div>
        <StudentFormField id="admission-sector" label="Sector" error={errors.sector?.message}>
          <Input
            id="admission-sector"
            placeholder="Piantini, Gazcue, Los Mina…"
            disabled={busy}
            {...form.register("sector")}
          />
        </StudentFormField>
        <StudentFormField
          id="admission-street"
          label="Calle y número"
          error={errors.streetAddress?.message}
        >
          <Input
            id="admission-street"
            placeholder="Calle, número, edificio o referencia"
            disabled={busy}
            {...form.register("streetAddress")}
          />
        </StudentFormField>
      </fieldset>

      <fieldset className="border-school-border space-y-4 border-t pt-4">
        <legend className={styles.sectionTitle}>Centro de procedencia</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StudentFormField
            id="admission-previousSchool"
            label="Nombre del centro"
            error={errors.previousSchoolName?.message}
          >
            <Input
              id="admission-previousSchool"
              placeholder="Escuela Básica…"
              disabled={busy}
              {...form.register("previousSchoolName")}
            />
          </StudentFormField>
          <StudentFormField
            id="admission-previousSchoolCode"
            label="Código MINERD / SIGERD"
            error={errors.previousSchoolCode?.message}
          >
            <Input
              id="admission-previousSchoolCode"
              disabled={busy}
              {...form.register("previousSchoolCode")}
            />
          </StudentFormField>
        </div>
      </fieldset>

      <fieldset className="border-school-border space-y-4 border-t pt-4">
        <legend className={styles.sectionTitle}>Tutor principal</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StudentFormField
            id="admission-guardianName"
            label="Nombre completo *"
            error={errors.guardianFullName?.message}
          >
            <Input
              id="admission-guardianName"
              autoComplete="off"
              aria-invalid={!!errors.guardianFullName}
              disabled={busy}
              {...form.register("guardianFullName")}
            />
          </StudentFormField>
          <StudentFormField
            id="admission-guardianRelationship"
            label="Parentesco *"
            error={errors.guardianRelationship?.message}
          >
            <Input
              id="admission-guardianRelationship"
              placeholder="Madre, padre, tutor…"
              aria-invalid={!!errors.guardianRelationship}
              disabled={busy}
              {...form.register("guardianRelationship")}
            />
          </StudentFormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StudentFormField
            id="admission-guardianPhone"
            label="Teléfono"
            error={errors.guardianPhoneNumber?.message}
          >
            <Input
              id="admission-guardianPhone"
              type="tel"
              placeholder="809-555-0000"
              aria-invalid={!!errors.guardianPhoneNumber}
              disabled={busy}
              {...form.register("guardianPhoneNumber")}
            />
          </StudentFormField>
          <StudentFormField
            id="admission-guardianEmail"
            label="Correo electrónico"
            error={errors.guardianEmail?.message}
          >
            <Input
              id="admission-guardianEmail"
              type="email"
              placeholder="correo@ejemplo.com"
              aria-invalid={!!errors.guardianEmail}
              disabled={busy}
              {...form.register("guardianEmail")}
            />
          </StudentFormField>
        </div>
        <p className={styles.note}>Indica al menos un teléfono o un correo del tutor.</p>
        <StudentFormField
          id="admission-guardianNationalId"
          label="Cédula del tutor"
          error={errors.guardianNationalIdNumber?.message}
        >
          <Input
            id="admission-guardianNationalId"
            placeholder="001-0000000-0"
            disabled={busy}
            {...form.register("guardianNationalIdNumber")}
          />
        </StudentFormField>
      </fieldset>

      <fieldset className="border-school-border space-y-3 border-t pt-4">
        <legend className={styles.sectionTitle}>Documentos entregados</legend>
        {s.requirements.length ? (
          <Controller
            name="receivedRequirementIds"
            control={form.control}
            render={({ field }) => (
              <div className={styles.checklist}>
                {s.requirements.map((item) => {
                  const checked = field.value.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={styles.checkRow}
                      data-checked={checked || undefined}
                    >
                      <Checkbox
                        className={styles.checkBox}
                        checked={checked}
                        disabled={busy}
                        onChange={() =>
                          field.onChange(
                            checked
                              ? field.value.filter((id) => id !== item.id)
                              : [...field.value, item.id],
                          )
                        }
                      />
                      <span className={styles.checkContent}>
                        <span className={styles.checkTitleRow}>
                          <span className={styles.checkTitle}>{item.displayName}</span>
                          {item.isMandatory && (
                            <span className={styles.checkBadge} data-checked={checked || undefined}>
                              {checked ? "Recibido" : "Obligatorio"}
                            </span>
                          )}
                        </span>
                        {item.description && (
                          <span className={styles.checkDesc}>{item.description}</span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          />
        ) : (
          <p className="text-school-small text-school-secondary">
            El colegio no tiene documentos de inscripción configurados.
          </p>
        )}
        <p className={styles.note}>Los documentos pendientes no impiden la inscripción.</p>
      </fieldset>

      <fieldset className="border-school-border space-y-4 border-t pt-4">
        <legend className={styles.sectionTitle}>Observaciones</legend>
        <StudentFormField id="admission-notes" label="Notas" error={errors.notes?.message}>
          <textarea
            id="admission-notes"
            className={styles.textarea}
            placeholder="Información adicional sobre la solicitud."
            disabled={busy}
            {...form.register("notes")}
          />
        </StudentFormField>
      </fieldset>
    </StudentSidePanel>
  );
}
