import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useSchoolDialog } from "../../hooks/use-school-dialog";
import type { AssignmentTeacherChangeState } from "../hooks/use-assignment-teacher-change";
import { selectAcademicTeachers, type AcademicMember } from "../schemas/academic-view";

export function AssignmentTeacherChangeDialog({
  state: c,
  members,
}: {
  state: AssignmentTeacherChangeState;
  members: AcademicMember[];
}) {
  const ref = useSchoolDialog(true);
  if (!c.target) return null;
  const current = c.target.currentTeacherMembershipId;
  const options = selectAcademicTeachers(members)
    .filter((item) => item.membershipId !== current)
    .map((item) => ({ value: item.membershipId, label: item.displayName }));
  return (
    <Dialog
      ref={ref}
      aria-labelledby="assignment-teacher-title"
      aria-describedby="assignment-teacher-description"
      onCancel={(event) => {
        event.preventDefault();
        c.cancel();
      }}
    >
      <div className="space-y-5" aria-busy={c.isSaving}>
        <h2 className="text-school-section" id="assignment-teacher-title">
          Cambiar docente
        </h2>
        <p
          className="text-school-button text-school-secondary leading-5.5"
          id="assignment-teacher-description"
        >
          {c.target.label} (hoy: {c.target.currentTeacherName}). La asistencia y las notas ya
          registradas se conservan; desde ahora el nuevo docente verá el curso y registrará en esta
          materia.
        </p>
        <Select
          id="assignment-teacher-member"
          name="teacherMembershipId"
          value={c.teacherId}
          onValueChange={c.setTeacherId}
          options={options}
          placeholder="Selecciona el nuevo docente"
          searchable
          searchPlaceholder="Buscar docente…"
          aria-label="Nuevo docente"
          disabled={c.isSaving}
        />
        {c.error && (
          <p role="alert" className="text-school-small text-school-error font-medium">
            {c.error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button variant="outline" disabled={c.isSaving} onClick={c.cancel}>
            Cancelar
          </Button>
          <Button disabled={c.isSaving || !c.teacherId} onClick={c.confirm}>
            {c.isSaving ? "Guardando…" : "Cambiar docente"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
