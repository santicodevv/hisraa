import { cn } from "@/lib/utils";
import {
  courseOccupancyPercent,
  courseRemainingSeats,
  courseStudentsLabel,
  type CourseSummaryDto,
} from "../schemas/course-schemas";
import styles from "./courses.module.css";

export function CourseCapacityBar({ course }: { course: CourseSummaryDto }) {
  const percent = courseOccupancyPercent(course);
  const full = courseRemainingSeats(course) === 0;
  const high = !full && percent >= 90;
  return (
    <div className={styles.capacityBlock}>
      <div className={styles.capacityLine}>
        <strong className="tabular-nums">{courseStudentsLabel(course)}</strong>
        {full ? (
          <span className={styles.capacityFullTag}>Completo</span>
        ) : (
          <span className={cn(styles.capacityPct, high && styles.capacityPctHigh, "tabular-nums")}>
            {percent}%
          </span>
        )}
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
          className={cn(styles.bar, high && styles.barHigh, full && styles.barFull)}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
