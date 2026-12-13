import { Controller } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { SchoolFormField } from "../../components/school-form-field";
import {
  ENROLLMENT_ADMISSION_TYPE_OPTIONS,
  INITIAL_ENROLLMENT_STATUS_OPTIONS,
  SCHOLARSHIP_STATUS_OPTIONS,
} from "@/features/school/students/schemas/students-schemas";
import type { EnrollmentsWorkspaceState } from "../hooks/use-enrollments-workspace";
import { enrollmentStudentLabel, enrollmentSectionLabel } from "../schemas/enrollment-selectors";
import { EnrollmentIcon } from "./enrollment-icon";
import styles from "./enrollments.module.css";

export function EnrollmentPanel({ state: s }: { state: EnrollmentsWorkspaceState }) {
  const studentId = s.id + "-student";
  const sectionId = s.id + "-section";
  const studentError = s.form.formState.errors.studentId?.message;
  const showPreviousSchool = s.formAdmissionType !== "Returning";
  const showScholarshipNotes =
    s.formScholarshipStatus === "Partial" || s.formScholarshipStatus === "Full";
  const studentOptions = s.eligibleStudents.map((student) => ({
    value: student.id,
    label: enrollmentStudentLabel(student),
  }));
  const sectionOptions = s.availableSections.map((section) => ({
    value: section.sectionId,
    label: enrollmentSectionLabel(section),
  }));

  return (
    <SchoolSidePanel
      title="Matricular estudiante"
      subtitle={`Año escolar ${s.selectedYear?.code ?? "no disponible"}`}
      titleId={s.id + "-panel-title"}
      busy={s.busy}
      onClose={s.closePanel}
      onExitAnimationReady={s.registerPanelExit}
      onSubmit={s.submit}
      submitLabel="Matricular"
      submitDisabled={!s.eligibleStudents.length || !s.availableSections.length}
    >
      <SchoolFormField
        id={studentId}
        label="Estudiante"
        error={studentError}
        hint="Solo aparecen estudiantes activos sin matrícula en este año."
      >
        <Controller
          name="studentId"
          control={s.form.control}
          render={({ field }) => (
            <Select
              id={studentId}
              name={field.name}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              options={studentOptions}
              searchable
              searchPlaceholder="Buscar por nombre, código o SIGERD"
              placeholder="Seleccionar estudiante"
              emptyMessage="No hay estudiantes que coincidan."
              aria-label="Estudiante"
              disabled={s.busy}
              aria-invalid={!!studentError}
              aria-describedby={`${studentId}-hint${studentError ? ` ${studentId}-error` : ""}`}
            />
          )}
        />
      </SchoolFormField>
      {!s.eligibleStudents.length && (
        <p className="text-school-small text-school-secondary">
          No hay expedientes disponibles para matricular en este año.
        </p>
      )}
      <SchoolFormField
        id={sectionId}
        label="Sección"
        error={s.form.formState.errors.sectionId?.message}
        hint={
          s.formSection
            ? `${s.formSection.availableSeats} cupos disponibles`
            : "Solo se muestran secciones abiertas con cupos."
        }
      >
        <Controller
          name="sectionId"
          control={s.form.control}
          render={({ field }) => (
            <Select
              id={sectionId}
              name={field.name}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              options={sectionOptions}
              aria-label="Sección"
              disabled={s.busy}
              placeholder="Seleccionar sección"
              emptyMessage="No hay secciones abiertas con cupos."
              aria-invalid={!!s.form.formState.errors.sectionId}
              aria-describedby={`${sectionId}-hint${s.form.formState.errors.sectionId ? ` ${sectionId}-error` : ""}`}
            />
          )}
        />
      </SchoolFormField>

      <div className="grid grid-cols-2 gap-4">
        <SchoolFormField id={s.id + "-admission-type"} label="Tipo de ingreso">
          <Controller
            name="admissionType"
            control={s.form.control}
            render={({ field }) => (
              <Select
                id={s.id + "-admission-type"}
                name={field.name}
                ref={field.ref}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                options={ENROLLMENT_ADMISSION_TYPE_OPTIONS}
                aria-label="Tipo de ingreso"
                disabled={s.busy}
              />
            )}
          />
        </SchoolFormField>
        <SchoolFormField id={s.id + "-initial-status"} label="Estado inicial">
          <Controller
            name="initialStatus"
            control={s.form.control}
            render={({ field }) => (
              <Select
                id={s.id + "-initial-status"}
                name={field.name}
                ref={field.ref}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                options={INITIAL_ENROLLMENT_STATUS_OPTIONS}
                aria-label="Estado inicial"
                disabled={s.busy}
              />
            )}
          />
        </SchoolFormField>
      </div>

      <label className="text-school-body flex items-center gap-2.5">
        <Checkbox disabled={s.busy} {...s.form.register("isRepeatingGrade")} />
        <span>Estudiante repitente del grado</span>
      </label>

      <div className="grid grid-cols-2 gap-4">
        <SchoolFormField id={s.id + "-scholarship"} label="Beca">
          <Controller
            name="scholarshipStatus"
            control={s.form.control}
            render={({ field }) => (
              <Select
                id={s.id + "-scholarship"}
                name={field.name}
                ref={field.ref}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                options={SCHOLARSHIP_STATUS_OPTIONS}
                aria-label="Beca"
                disabled={s.busy}
              />
            )}
          />
        </SchoolFormField>
        {showScholarshipNotes && (
          <SchoolFormField
            id={s.id + "-scholarship-notes"}
            label="Detalle de beca"
            error={s.form.formState.errors.scholarshipNotes?.message}
          >
            <Input
              id={s.id + "-scholarship-notes"}
              placeholder="Porcentaje o convenio"
              disabled={s.busy}
              {...s.form.register("scholarshipNotes")}
            />
          </SchoolFormField>
        )}
      </div>

      {showPreviousSchool && (
        <fieldset className="border-school-border space-y-3 border-t pt-4">
          <legend className="text-school-label text-school-secondary font-semibold">
            Centro educativo de procedencia (opcional)
          </legend>
          <SchoolFormField
            id={s.id + "-prev-school"}
            label="Nombre del centro"
            error={s.form.formState.errors.previousSchoolName?.message}
          >
            <Input
              id={s.id + "-prev-school"}
              placeholder="Colegio o escuela anterior"
              disabled={s.busy}
              {...s.form.register("previousSchoolName")}
            />
          </SchoolFormField>
          <SchoolFormField
            id={s.id + "-prev-minerd"}
            label="Código MINERD / SIGERD del centro"
            error={s.form.formState.errors.previousSchoolMinerdCode?.message}
          >
            <Input
              id={s.id + "-prev-minerd"}
              placeholder="Ej. 01002345"
              disabled={s.busy}
              {...s.form.register("previousSchoolMinerdCode")}
            />
          </SchoolFormField>
        </fieldset>
      )}

      <SchoolFormField id={s.id + "-date"} label="Fecha de matrícula">
        <div className={styles.readonlyField}>
          <Input
            id={s.id + "-date"}
            value="Se registra automáticamente al matricular"
            readOnly
            className="text-sm"
          />
          <span>
            <EnrollmentIcon name="calendar" />
          </span>
        </div>
      </SchoolFormField>
    </SchoolSidePanel>
  );
}
