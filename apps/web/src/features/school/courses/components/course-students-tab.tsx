import { Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { SchoolIcon } from "@/components/shared/school-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { placementStudentsLabel } from "../../enrollments/schemas/placement-schemas";
import type { CourseDetailDto } from "../schemas/course-schemas";
import type { CourseDetailState } from "../hooks/use-course-detail";
import type { CoursePlacementState } from "../hooks/use-course-placement";
import type { CourseStudentActionsState } from "../hooks/use-course-student-actions";
import { CourseRosterRow } from "./course-roster-row";
import styles from "./courses.module.css";

export function CourseStudentsTab({
  detail,
  state,
  placement,
  actions,
}: {
  detail: CourseDetailDto;
  state: CourseDetailState;
  placement: CoursePlacementState;
  actions: CourseStudentActionsState;
}) {
  const total = detail.students.length;
  return (
    <section className={styles.panel} aria-label="Estudiantes del curso">
      <div className={styles.panelHead}>
        <div className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <Input
            type="search"
            aria-label="Buscar estudiante"
            placeholder="Buscar por nombre o código"
            value={state.query}
            onChange={(event) => state.setQuery(event.target.value)}
          />
        </div>
        <span className="text-school-small text-school-secondary flex-1">
          {placementStudentsLabel(total)}
        </span>
        {placement.available && (
          <Button onClick={placement.show}>
            <Plus size={16} aria-hidden="true" />
            Agregar estudiantes
            {detail.candidates.length > 0 && ` (${detail.candidates.length})`}
          </Button>
        )}
      </div>
      {state.students.length === 0 ? (
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          icon={<SchoolIcon name="empty-students" />}
          title={total === 0 ? "Este curso aún no tiene estudiantes" : "Ningún estudiante coincide"}
          description={
            total === 0
              ? placement.available
                ? "Usa Agregar estudiantes para ubicar a quienes esperan sección."
                : "Cuando se ubiquen estudiantes aparecerán aquí."
              : "Prueba con otro nombre o código."
          }
        />
      ) : (
        <ul className={styles.list}>
          {state.students.map((student, index) => (
            <CourseRosterRow
              key={student.enrollmentId}
              student={student}
              index={index}
              actions={actions}
              canTransfer={detail.transferTargets.length > 0}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
