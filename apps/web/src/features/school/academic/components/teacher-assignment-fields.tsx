import { Controller } from "react-hook-form";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { SchoolFormField } from "../../components/school-form-field";
import { selectAcademicTeachers, type AcademicMember } from "../schemas/academic-view";
import type { AcademicState } from "../hooks/use-academic-workspace";
export function TeacherAssignmentFields({
  state: s,
  members,
}: {
  state: AcademicState;
  members: AcademicMember[];
}) {
  const f = s.assignmentForm,
    e = f.formState.errors;
  return (
    <>
      <SchoolFormField
        id="academic-assignment-section"
        label="Sección *"
        error={e.sectionId?.message}
      >
        <Controller
          name="sectionId"
          control={f.control}
          render={({ field }) => (
            <Select
              id="academic-assignment-section"
              name={field.name}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              options={s.availableSections.map((item) => ({
                value: item.id,
                label: `${item.academicYearCode} · ${item.gradeLevelName} ${item.code}`,
              }))}
              placeholder="Selecciona una sección"
              searchable
              searchPlaceholder="Buscar sección…"
              aria-label="Sección"
              disabled={s.isPending}
              aria-invalid={!!e.sectionId}
              aria-describedby={e.sectionId ? "academic-assignment-section-error" : undefined}
            />
          )}
        />
      </SchoolFormField>
      <SchoolFormField
        id="academic-assignment-subject"
        label="Materia *"
        error={e.subjectId?.message}
      >
        <Controller
          name="subjectId"
          control={f.control}
          render={({ field }) => (
            <Select
              id="academic-assignment-subject"
              name={field.name}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              options={s.overview.subjects.map((item) => ({ value: item.id, label: item.name }))}
              placeholder="Selecciona una materia"
              searchable
              searchPlaceholder="Buscar materia…"
              aria-label="Materia"
              disabled={s.isPending}
              aria-invalid={!!e.subjectId}
              aria-describedby={e.subjectId ? "academic-assignment-subject-error" : undefined}
            />
          )}
        />
      </SchoolFormField>
      <SchoolFormField
        id="academic-assignment-member"
        label="Docente institucional *"
        error={e.teacherMembershipId?.message}
      >
        <Controller
          name="teacherMembershipId"
          control={f.control}
          render={({ field }) => (
            <Select
              id="academic-assignment-member"
              name={field.name}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              options={selectAcademicTeachers(members).map((item) => ({
                value: item.membershipId,
                label: item.displayName,
              }))}
              placeholder="Selecciona un docente"
              searchable
              searchPlaceholder="Buscar docente…"
              aria-label="Docente institucional"
              disabled={s.isPending}
              aria-invalid={!!e.teacherMembershipId}
              aria-describedby={
                e.teacherMembershipId ? "academic-assignment-member-error" : undefined
              }
            />
          )}
        />
      </SchoolFormField>
      <SchoolFormField
        id="academic-assignment-hours"
        label="Horas semanales *"
        error={e.weeklyHours?.message}
        hint="Horas pedagógicas por semana"
      >
        <Input
          id="academic-assignment-hours"
          type="number"
          min={1}
          max={40}
          placeholder="1 a 40"
          disabled={s.isPending}
          aria-invalid={!!e.weeklyHours}
          aria-describedby={"academic-assignment-hours-" + (e.weeklyHours ? "error" : "hint")}
          {...f.register("weeklyHours", { valueAsNumber: true })}
        />
      </SchoolFormField>
    </>
  );
}
