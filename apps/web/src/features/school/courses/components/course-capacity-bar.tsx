import { cn } from "@/lib/utils";
import {
  courseOccupancyPercent,
  courseRemainingSeats,
  courseStudentsLabel,
  type CourseSummaryDto,
} from "../schemas/course-schemas";
import styles from "./courses.module.css";

export function CourseCapacityBar({ course }: { course: CourseSummaryDto }) {
  const full = courseRemainingSeats(course) === 0;
  return (
    <div>
      <div className={styles.capacityLine}>
        <strong className="tabular-nums">{courseStudentsLabel(course)}</strong>
        {full && <span>Completo</span>}
      </div>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={`Ocupación de ${course.label}`}
        aria-valuemin={0}
        aria-valuemax={course.capacity}
        aria-valuenow={Math.min(course.activeCount, course.capacity)}
      >
        <div
          className={cn(styles.bar, full && styles.barFull)}
          style={{ width: `${courseOccupancyPercent(course)}%` }}
        />
      </div>
    </div>
  );
}
