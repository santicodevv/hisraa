import { Input } from "@/components/ui/input";
import { SchoolIcon } from "@/components/shared/school-icon";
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
        <div className={styles.fieldIcon}>
          <span>
            <SchoolIcon name="search" />
          </span>
          <Input
            id={studentId}
            name="studentSearch"
            list={s.id + "-students"}
            autoComplete="off"
            placeholder="Buscar por nombre, código o SIGERD"
            value={s.studentQuery}
            onChange={(event) => s.changeStudent(event.target.value)}
            disabled={s.busy}
            aria-invalid={!!studentError}
            aria-describedby={`${studentId}-hint${studentError ? ` ${studentId}-error` : ""}`}
          />
        </div>
        <input type="hidden" {...s.form.register("studentId")} />
        <datalist id={s.id + "-students"}>
          {s.eligibleStudents.map((student) => (
            <option key={student.id} value={enrollmentStudentLabel(student)} />
          ))}
        </datalist>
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
        <div className={styles.selectWrap}>
          <select
            id={sectionId}
            className={styles.select}
            {...s.form.register("sectionId")}
            disabled={s.busy}
            aria-invalid={!!s.form.formState.errors.sectionId}
            aria-describedby={`${sectionId}-hint${s.form.formState.errors.sectionId ? ` ${sectionId}-error` : ""}`}
          >
            <option value="">Seleccionar sección</option>
            {s.availableSections.map((section) => (
              <option key={section.sectionId} value={section.sectionId}>
                {enrollmentSectionLabel(section)}
              </option>
            ))}
          </select>
          <span className={styles.selectIcon}>
            <EnrollmentIcon name="down" />
          </span>
        </div>
      </SchoolFormField>

      <div className="grid grid-cols-2 gap-4">
        <SchoolFormField id={s.id + "-admission-type"} label="Tipo de ingreso">
          <div className={styles.selectWrap}>
            <select
              id={s.id + "-admission-type"}
              className={styles.select}
              disabled={s.busy}
              {...s.form.register("admissionType")}
            >
              {ENROLLMENT_ADMISSION_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className={styles.selectIcon}>
              <EnrollmentIcon name="down" />
            </span>
          </div>
        </SchoolFormField>
        <SchoolFormField id={s.id + "-initial-status"} label="Estado inicial">
          <div className={styles.selectWrap}>
            <select
              id={s.id + "-initial-status"}
              className={styles.select}
              disabled={s.busy}
              {...s.form.register("initialStatus")}
            >
              {INITIAL_ENROLLMENT_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className={styles.selectIcon}>
              <EnrollmentIcon name="down" />
            </span>
          </div>
        </SchoolFormField>
      </div>

      <label className="text-school-body flex items-center gap-2.5">
        <input
          type="checkbox"
          className="size-4 rounded border-neutral-300"
          disabled={s.busy}
          {...s.form.register("isRepeatingGrade")}
        />
        <span>Estudiante repitente del grado</span>
      </label>

      <div className="grid grid-cols-2 gap-4">
        <SchoolFormField id={s.id + "-scholarship"} label="Beca">
          <div className={styles.selectWrap}>
            <select
              id={s.id + "-scholarship"}
              className={styles.select}
              disabled={s.busy}
              {...s.form.register("scholarshipStatus")}
            >
              {SCHOLARSHIP_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className={styles.selectIcon}>
              <EnrollmentIcon name="down" />
            </span>
          </div>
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
