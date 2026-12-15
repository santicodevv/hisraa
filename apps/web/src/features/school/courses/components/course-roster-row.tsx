import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getEnrollmentStatusMeta } from "@/features/school/students/schemas/students-schemas";
import { studentBadges, type CourseStudentDto } from "../schemas/course-schemas";
import type { CourseStudentActionsState } from "../hooks/use-course-student-actions";
import styles from "./courses.module.css";

export function CourseRosterRow({
  student,
  index,
  actions,
  canTransfer,
}: {
  student: CourseStudentDto;
  index: number;
  actions: CourseStudentActionsState;
  canTransfer: boolean;
}) {
  const badges = studentBadges(student);
  return (
    <li className={styles.row} style={{ animationDelay: `${Math.min(index, 10) * 20}ms` }}>
      <div className={styles.rowMain}>
        <span className={styles.rowName}>{student.studentFullName}</span>
        <span className={styles.meta}>{student.studentCode}</span>
      </div>
      <div className={styles.badges}>
        {student.status !== "Active" && (
          <Badge variant="secondary">{getEnrollmentStatusMeta(student.status).label}</Badge>
        )}
        {badges.map((badge) => (
          <Badge key={badge.label} variant={badge.variant}>
            {badge.label}
          </Badge>
        ))}
      </div>
      {actions.canManage && (
        <div className={styles.rowActions}>
          {canTransfer && student.status === "Active" && (
            <Button
              variant="outline"
              size="sm"
              disabled={actions.busy}
              onClick={() => actions.openTransfer(student)}
            >
              Trasladar
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={actions.busy}
            onClick={() => actions.openStatus(student, "Withdrawn")}
          >
            Retirar
          </Button>
        </div>
      )}
    </li>
  );
}
