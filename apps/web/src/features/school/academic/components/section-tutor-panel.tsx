import { Controller } from "react-hook-form";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ProblemAlert } from "@/components/api/problem-alert";
import { SchoolSidePanel } from "../../components/school-side-panel";
import { SchoolFormField } from "../../components/school-form-field";
import { selectAcademicTeachers, type AcademicMember } from "../schemas/academic-view";
import type { SectionTutorState } from "../hooks/use-section-tutor";

export function SectionTutorPanel({
  state: s,
  members,
}: {
  state: SectionTutorState;
  members: AcademicMember[];
}) {
  if (!s.section) return null;
  const teachers = selectAcademicTeachers(members);
  return (
    <SchoolSidePanel
      title="Tutor (encargado del curso)"
      subtitle={`${s.section.gradeLevelName} ${s.section.code} · ${s.section.academicYearCode}`}
      busy={s.saving}
      onClose={s.close}
      onSubmit={s.submit}
      onExitAnimationReady={s.registerExit}
      submitLabel={s.currentTutor ? "Guardar cambios" : "Asignar tutor"}
      submitDisabled={s.loading || !s.loaded || !teachers.length}
    >
      <p className="text-school-small text-school-secondary">
        Cada sección tiene un único tutor por año escolar. El tutor es el encargado del curso y
        decide la promoción de sus estudiantes. Escribe la observación de cada boletín y, con los
        cuatro períodos publicados, aprueba la final en Boletines.
      </p>
      {s.problem && <ProblemAlert problem={s.problem} />}
      {!s.loading && !s.loaded && (
        <Button
          variant="outline"
          onClick={() => {
            if (s.section) void s.open(s.section);
          }}
        >
          Reintentar consulta
        </Button>
      )}
      {s.loading ? (
        <p role="status" className="text-school-small text-school-secondary">
          Consultando tutor actual…
        </p>
      ) : (
        <>
          <p className="text-school-small text-school-secondary">
            Actualmente:{" "}
            {s.loaded
              ? (s.currentTutor?.tutorDisplayName ?? "Sin tutor asignado")
              : "No se pudo consultar el tutor actual"}
          </p>
          <SchoolFormField
            id="section-tutor-membership"
            label="Tutor (encargado del curso) *"
            error={s.form.formState.errors.teacherMembershipId?.message}
          >
            <Controller
              name="teacherMembershipId"
              control={s.form.control}
              render={({ field }) => (
                <Select
                  id="section-tutor-membership"
                  name={field.name}
                  ref={field.ref}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={teachers.map((teacher) => ({
                    value: teacher.membershipId,
                    label: teacher.displayName,
                  }))}
                  aria-label="Docente tutor"
                  placeholder="Selecciona un docente"
                  searchable
                  searchPlaceholder="Buscar docente tutor…"
                  disabled={s.saving || !s.loaded}
                  aria-invalid={!!s.form.formState.errors.teacherMembershipId}
                  aria-describedby={
                    s.form.formState.errors.teacherMembershipId
                      ? "section-tutor-membership-error"
                      : undefined
                  }
                />
              )}
            />
          </SchoolFormField>
          {!teachers.length && (
            <p className="text-school-small text-school-secondary">
              No hay docentes activos disponibles. Revisa las membresías antes de asignar el tutor.
            </p>
          )}
        </>
      )}
    </SchoolSidePanel>
  );
}
