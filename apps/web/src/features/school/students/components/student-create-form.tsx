import { Input } from "@/components/ui/input";
import { StudentFormField } from "./student-form-field";
import { StudentSidePanel } from "./student-side-panel";
import { StudentProfileFields } from "./student-rd-fields";
import type { ReturnTypeOfStudents } from "../hooks/use-students-workspace";
import styles from "./students.module.css";

export function StudentCreateForm({
  state: s,
  guardian = false,
  editingStudent = false,
}: {
  state: ReturnTypeOfStudents;
  guardian?: boolean;
  editingStudent?: boolean;
}) {
  const guardianErrors = s.guardianForm.formState.errors;
  const isEditingGuardian = guardian && Boolean(s.editingGuardian);
  const title = guardian
    ? isEditingGuardian
      ? "Editar responsable"
      : "Nuevo responsable"
    : editingStudent
      ? "Editar ficha del estudiante"
      : "Nuevo estudiante";
  const subtitle = guardian
    ? "Padre, madre o tutor"
    : editingStudent && s.editingStudent
      ? `Expediente ${s.editingStudent.studentCode}`
      : "Expediente permanente";
  const submitLabel = guardian
    ? isEditingGuardian
      ? "Guardar responsable"
      : "Registrar responsable"
    : editingStudent
      ? "Guardar cambios"
      : "Crear expediente";

  return (
    <StudentSidePanel
      title={title}
      subtitle={subtitle}
      busy={s.isPending}
      onClose={s.closeCreatePanel}
      onExitAnimationReady={s.registerCreatePanelExit}
      onSubmit={
        guardian
          ? s.submitCreateGuardian
          : editingStudent
            ? s.submitUpdateStudent
            : s.submitCreateStudent
      }
      submitLabel={submitLabel}
    >
      {guardian ? (
        <>
          {!isEditingGuardian && (
            <p className="text-school-small text-school-secondary">
              Puedes adjuntar la cédula después de registrar al responsable, desde «Documentos» en
              el directorio de responsables. Su consulta y carga requieren permiso de documentos.
            </p>
          )}
          <StudentFormField
            id="guardian-fullName"
            label="Nombre completo *"
            error={guardianErrors.fullName?.message}
          >
            <Input
              id="guardian-fullName"
              autoFocus
              autoComplete="name"
              aria-invalid={!!guardianErrors.fullName}
              aria-describedby={guardianErrors.fullName ? "guardian-fullName-error" : undefined}
              placeholder="Nombre y apellidos"
              disabled={s.isPending}
              {...s.guardianForm.register("fullName")}
            />
          </StudentFormField>
          <StudentFormField
            id="guardian-email"
            label="Correo electrónico (opcional)"
            error={guardianErrors.email?.message}
          >
            <Input
              id="guardian-email"
              type="email"
              autoComplete="email"
              aria-invalid={!!guardianErrors.email}
              aria-describedby={guardianErrors.email ? "guardian-email-error" : undefined}
              placeholder="correo@ejemplo.com"
              disabled={s.isPending}
              {...s.guardianForm.register("email")}
            />
          </StudentFormField>
          <div className="grid grid-cols-2 gap-4">
            <StudentFormField
              id="guardian-phoneNumber"
              label="Teléfono principal"
              error={guardianErrors.phoneNumber?.message}
            >
              <Input
                id="guardian-phoneNumber"
                type="tel"
                autoComplete="tel"
                placeholder="809-555-0000"
                aria-invalid={!!guardianErrors.phoneNumber}
                aria-describedby={
                  guardianErrors.phoneNumber ? "guardian-phoneNumber-error" : undefined
                }
                disabled={s.isPending}
                {...s.guardianForm.register("phoneNumber")}
              />
            </StudentFormField>
            <StudentFormField
              id="guardian-secondaryPhoneNumber"
              label="Teléfono secundario"
              error={guardianErrors.secondaryPhoneNumber?.message}
            >
              <Input
                id="guardian-secondaryPhoneNumber"
                type="tel"
                placeholder="829-555-0000"
                aria-invalid={!!guardianErrors.secondaryPhoneNumber}
                aria-describedby={
                  guardianErrors.secondaryPhoneNumber
                    ? "guardian-secondaryPhoneNumber-error"
                    : undefined
                }
                disabled={s.isPending}
                {...s.guardianForm.register("secondaryPhoneNumber")}
              />
            </StudentFormField>
          </div>
          <StudentFormField
            id="guardian-nationalIdNumber"
            label="Cédula o documento de identidad"
            error={guardianErrors.nationalIdNumber?.message}
          >
            <Input
              id="guardian-nationalIdNumber"
              placeholder="001-0000000-0"
              aria-invalid={!!guardianErrors.nationalIdNumber}
              aria-describedby={
                guardianErrors.nationalIdNumber ? "guardian-nationalIdNumber-error" : undefined
              }
              disabled={s.isPending}
              {...s.guardianForm.register("nationalIdNumber")}
            />
          </StudentFormField>
          <div className="grid grid-cols-2 gap-4">
            <StudentFormField
              id="guardian-occupation"
              label="Ocupación"
              error={guardianErrors.occupation?.message}
            >
              <Input
                id="guardian-occupation"
                placeholder="Docente, Comerciante…"
                disabled={s.isPending}
                {...s.guardianForm.register("occupation")}
              />
            </StudentFormField>
            <StudentFormField
              id="guardian-workplace"
              label="Lugar de trabajo"
              error={guardianErrors.workplace?.message}
            >
              <Input
                id="guardian-workplace"
                placeholder="Empresa o institución"
                disabled={s.isPending}
                {...s.guardianForm.register("workplace")}
              />
            </StudentFormField>
          </div>
        </>
      ) : editingStudent ? (
        <StudentProfileFields form={s.editStudentForm} busy={s.isPending} showCode={false} />
      ) : (
        <StudentProfileFields form={s.studentForm} busy={s.isPending} showCode={true} />
      )}
      <p className={styles.note}>
        {guardian
          ? "Registrar un responsable no crea una cuenta de acceso. Después podrás vincularlo a uno o varios estudiantes."
          : "El expediente es permanente. La matrícula en una sección se registra después desde su ficha."}
      </p>
    </StudentSidePanel>
  );
}
