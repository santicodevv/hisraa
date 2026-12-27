import { BookOpen, GraduationCap, UserRound } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";
import { placementStudentsLabel } from "../../enrollments/schemas/placement-schemas";
import type { CourseSubjectDto, CourseTechnicalTrackDto } from "../schemas/course-schemas";
import styles from "./courses.module.css";

export function CourseSubjectsTab({
  subjects,
  technicalTracks = [],
}: {
  subjects: readonly CourseSubjectDto[];
  technicalTracks?: readonly CourseTechnicalTrackDto[];
}) {
  return (
    <div className="space-y-4">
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
                <span className={styles.subjectIcon} aria-hidden="true">
                  <BookOpen size={15} />
                </span>
                <div className={styles.rowMain}>
                  <span className={styles.rowName}>{subject.subjectName}</span>
                  <span className={styles.subjectTeacher}>
                    <UserRound size={13} aria-hidden="true" />
                    <span>{subject.teacherName}</span>
                  </span>
                </div>
                {subject.isMine && (
                  <span className={cn(styles.courseBadge, styles.courseBadgePrimary)}>Tú</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {technicalTracks.length > 0 && (
        <section className={styles.panel} aria-label="Técnicas en este curso">
          <div className={styles.panelHead}>
            <span className={styles.panelCount}>
              Técnicas en este curso. Sus módulos se dan junto a los de otras secciones.
            </span>
          </div>
          <ul className={styles.list}>
            {technicalTracks.map((track, index) => (
              <li
                key={track.technicalTrackId}
                className={styles.row}
                style={{ animationDelay: `${Math.min(index, 10) * 20}ms` }}
              >
                <span className={styles.subjectIcon} aria-hidden="true">
                  <GraduationCap size={15} />
                </span>
                <div className={styles.rowMain}>
                  <span className={styles.rowName}>{track.name}</span>
                </div>
                <span className={cn(styles.courseBadge, styles.courseBadgeOutline)}>
                  {placementStudentsLabel(track.studentCount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
