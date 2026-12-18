import { cn } from "@/lib/utils";
import { getEnrollmentStatusMeta } from "@/features/school/students/schemas/students-schemas";
import { studentBadges, type CourseBadge, type CourseStudentDto } from "../schemas/course-schemas";
import type { CourseStudentActionsState } from "../hooks/use-course-student-actions";
import styles from "./courses.module.css";

const BADGE_CLASS: Record<CourseBadge["variant"], string> = {
  default: styles.courseBadgePrimary,
  outline: styles.courseBadgeOutline,
  warning: styles.courseBadgeWarning,
  secondary: styles.courseBadgeMuted,
};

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
        <span className={cn(styles.rowCode, "tabular-nums")}>{student.studentCode}</span>
      </div>
      {(student.status !== "Active" || badges.length > 0) && (
        <div className={styles.courseBadges}>
          {student.status !== "Active" && (
            <span className={cn(styles.courseBadge, styles.courseBadgeMuted)}>
              {getEnrollmentStatusMeta(student.status).label}
            </span>
          )}
          {badges.map((badge) => (
            <span key={badge.label} className={cn(styles.courseBadge, BADGE_CLASS[badge.variant])}>
              {badge.label}
            </span>
          ))}
        </div>
      )}
      {actions.canManage && (
        <div className={styles.rowActions}>
          {canTransfer && student.status === "Active" && (
            <button
              type="button"
              className={styles.rowActionBtn}
              disabled={actions.busy}
              onClick={() => actions.openTransfer(student)}
            >
              Trasladar
            </button>
          )}
          <button
            type="button"
            className={styles.rowActionDanger}
            disabled={actions.busy}
            onClick={() => actions.openStatus(student, "Withdrawn")}
          >
            Retirar
          </button>
        </div>
      )}
    </li>
  );
}
