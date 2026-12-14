import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { placementShiftLabel } from "../../enrollments/schemas/placement-schemas";
import {
  courseHref,
  courseTeacherBadges,
  courseTutorLabel,
  type CourseSummaryDto,
} from "../schemas/course-schemas";
import { CourseCapacityBar } from "./course-capacity-bar";
import styles from "./courses.module.css";

export function CourseCard({ course, index }: { course: CourseSummaryDto; index: number }) {
  const badges = courseTeacherBadges(course);
  return (
    <Link
      href={courseHref(course.sectionId)}
      className={styles.card}
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
    >
      <div className={styles.cardHead}>
        <div>
          <h3 className={styles.cardTitle}>{course.label}</h3>
          <p className={styles.meta}>{placementShiftLabel(course.shift)}</p>
        </div>
        {course.isClosed && <Badge variant="secondary">Cerrado</Badge>}
      </div>
      <CourseCapacityBar course={course} />
      <p className={styles.meta}>{courseTutorLabel(course)}</p>
      {badges.length > 0 && (
        <div className={styles.badges}>
          {badges.map((badge) => (
            <Badge key={badge.label} variant={badge.variant}>
              {badge.label}
            </Badge>
          ))}
        </div>
      )}
    </Link>
  );
}
