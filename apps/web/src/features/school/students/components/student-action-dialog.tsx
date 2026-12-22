import { StudentConfirmation } from "./student-confirmation";
import { Controller } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { StudentSidePanel } from "./student-side-panel";
import { StudentFormField } from "./student-form-field";
import { EnrollTechnicalField } from "./enroll-technical-field";
import type { ReturnTypeOfStudents } from "../hooks/use-students-workspace";
import styles from "./students.module.css";

export function StudentActionDialog({ state: s }: { state: ReturnTypeOfStudents }) {
  const action = s.openDrawer;
  if (s.confirmation) return <StudentConfirmation state={s} />;
  if (action !== "link-guardian" && action !== "enroll" && action !== "transfer") return null;
  const link = action === "link-guardian",
    transfer = action === "transfer";
  const label = link ? "Vincular responsable" : transfer ? "Trasladar" : "Matricular estudiante";
  const form = link
    ? s.submitLinkGuardian
    : transfer
      ? s.submitTransferSection
      : s.submitEnrollStudent;
  const subtitle = transfer
    ? `${s.transferringEnrollment?.studentFullName ?? ""} · ${s.transferringEnrollment?.gradeLevelCode ?? ""} ${s.transferringEnrollment?.sectionCode ?? ""}`
    : `${s.selectedStudent?.fullName ?? ""} · ${s.selectedStudent?.studentCode ?? ""}`;
  const error = link
    ? s.linkGuardianForm.formState.errors.guardianId?.message
    : transfer
      ? s.transferForm.formState.errors.targetSectionId?.message
      : s.enrollForm.formState.errors.sectionId?.message;
  const sections = s.availableSections.filter(
    (section) =>
      !transfer ||
      (section.academicYearId === s.transferringEnrollment?.academicYearId &&
        section.sectionId !== s.transferringEnrollment?.sectionId),
  );
  const guardianOptions = s.directory.guardians
    .filter(
      (guardian) => !s.selectedStudent?.guardians.some((link) => link.guardianId === guardian.id),
    )
    .map((guardian) => ({ value: guardian.id, label: `${guardian.fullName} · ${guardian.email}` }));
  const noAvailableGuardians = !guardianOptions.length;
  const guardianDescription =
    [error && "link-guardian-error", noAvailableGuardians && "link-guardian-hint"]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <StudentSidePanel
      title={transfer ? "Trasladar de sección" : label}
      subtitle={subtitle}
      busy={s.isPending}
      onClose={() => s.setOpenDrawer(null)}
      onSubmit={form}
      submitLabel={label}
      submitDisabled={link && noAvailableGuardians}
    >
      {link ? (
        <>
          <StudentFormField
            id="link-guardian"
            label="Responsable *"
            error={error}
            hint={
              noAvailableGuardians
                ? "Para registrar a otra persona, cierra este panel y elige «Nuevo responsable» en la ficha del estudiante."
                : undefined
            }
          >
            <Controller
              name="guardianId"
              control={s.linkGuardianForm.control}
              render={({ field }) => (
                <Select
                  {...field}
                  id="link-guardian"
                  autoFocus
                  searchable
                  allowEmpty
                  searchPlaceholder="Buscar nombre o correo…"
                  placeholder={
                    noAvailableGuardians
                      ? "Sin responsables disponibles"
                      : "Selecciona un responsable registrado"
                  }
                  emptyMessage={
                    s.directory.guardians.length
                      ? "Todos los responsables registrados ya están vinculados a este estudiante."
                      : "Todavía no hay responsables registrados."
                  }
                  aria-label="Responsable"
                  disabled={s.isPending}
                  aria-invalid={!!error}
                  aria-describedby={guardianDescription}
                  options={guardianOptions}
                  onValueChange={field.onChange}
                  className="w-full"
                />
              )}
            />
          </StudentFormField>
          <StudentFormField
            id="link-relationship"
            label="Parentesco *"
            error={s.linkGuardianForm.formState.errors.relationshipType?.message}
          >
            <Input
              id="link-relationship"
              placeholder="Madre, padre, tutor…"
              disabled={s.isPending}
              aria-invalid={!!s.linkGuardianForm.formState.errors.relationshipType}
              aria-describedby={
                s.linkGuardianForm.formState.errors.relationshipType
                  ? "link-relationship-error"
                  : undefined
              }
              {...s.linkGuardianForm.register("relationshipType")}
            />
          </StudentFormField>
          <div className={styles.switches}>
            {(
              [
                {
                  name: "hasAcademicAccess",
                  label: "Acceso académico",
                  detail: "Puede ver notas y asistencia",
                },
                {
                  name: "hasFinancialResponsibility",
                  label: "Responsabilidad financiera",
                  detail: "Responde por los pagos",
                },
                {
                  name: "hasPickupAuthorization",
                  label: "Recogida autorizada",
                  detail: "Puede retirar al estudiante",
                },
              ] as const
            ).map((item) => (
              <div className={styles.switchRow} key={item.name}>
                <div className="min-w-0 flex-1">
                  <label htmlFor={item.name} className="text-school-button font-semibold">
                    {item.label}
                  </label>
                  <p
                    className="text-school-label text-school-secondary mt-0.5"
                    id={item.name + "-description"}
                  >
                    {item.detail}
                  </p>
                </div>
                <Switch
                  id={item.name}
                  aria-describedby={item.name + "-description"}
                  disabled={s.isPending}
                  {...s.linkGuardianForm.register(item.name)}
                />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <StudentFormField
            id="enrollment-section"
            label={transfer ? "Sección de destino *" : "Sección *"}
            error={error}
            hint={
              transfer
                ? "Solo aparecen secciones del mismo año con cupos disponibles."
                : "Solo aparecen secciones abiertas con cupos disponibles."
            }
          >
            {transfer ? (
              <Controller
                name="targetSectionId"
                control={s.transferForm.control}
                render={({ field }) => (
                  <Select
                    {...field}
                    id="enrollment-section"
                    autoFocus
                    searchable
                    searchPlaceholder="Buscar sección, grado o año…"
                    placeholder="Selecciona una sección con cupos"
                    aria-label="Sección de destino"
                    disabled={s.isPending}
                    aria-invalid={!!error}
                    aria-describedby={
                      error ? "enrollment-section-error" : "enrollment-section-hint"
                    }
                    options={sections.map((section) => ({
                      value: section.sectionId,
                      label: `${section.gradeLevelName} ${section.sectionCode} · ${section.academicYearCode} · ${section.availableSeats} cupos`,
                    }))}
                    onValueChange={field.onChange}
                    className="w-full"
                  />
                )}
              />
            ) : (
              <Controller
                name="sectionId"
                control={s.enrollForm.control}
                render={({ field }) => (
                  <Select
                    {...field}
                    id="enrollment-section"
                    autoFocus
                    searchable
                    searchPlaceholder="Buscar sección, grado o año…"
                    placeholder="Selecciona una sección con cupos"
                    aria-label="Sección"
                    disabled={s.isPending}
                    aria-invalid={!!error}
                    aria-describedby={
                      error ? "enrollment-section-error" : "enrollment-section-hint"
                    }
                    options={sections.map((section) => ({
                      value: section.sectionId,
                      label: `${section.gradeLevelName} ${section.sectionCode} · ${section.academicYearCode} · ${section.availableSeats} cupos`,
                    }))}
                    onValueChange={field.onChange}
                    className="w-full"
                  />
                )}
              />
            )}
          </StudentFormField>
          {!transfer && <EnrollTechnicalField state={s} />}
        </>
      )}
    </StudentSidePanel>
  );
}
