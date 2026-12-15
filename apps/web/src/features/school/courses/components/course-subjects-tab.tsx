import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import type { CourseSubjectDto } from "../schemas/course-schemas";
import styles from "./courses.module.css";

export function CourseSubjectsTab({ subjects }: { subjects: readonly CourseSubjectDto[] }) {
  return (
    <section className={styles.panel} aria-label="Materias del curso">
      {subjects.length === 0 ? (
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          title="Sin materias asignadas"
          description="Asigna docentes a este curso en Carga docente."
        />
      ) : (
        <ul className={styles.list}>
          {subjects.map((subject, index) => (
            <li
              key={subject.teacherAssignmentId}
              className={styles.row}
              style={{ animationDelay: `${Math.min(index, 10) * 20}ms` }}
            >
              <div className={styles.rowMain}>
                <span className={styles.rowName}>{subject.subjectName}</span>
                <span className={styles.meta}>{subject.teacherName}</span>
              </div>
              {subject.isMine && <Badge variant="default">Tú</Badge>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
