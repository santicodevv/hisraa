import Link from "next/link";
import { ChevronRight, Lock, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SchoolShift } from "@/lib/api/types";
import { placementShiftLabel } from "../../enrollments/schemas/placement-schemas";
import {
  courseHref,
  courseTeacherBadges,
  courseTutorLabel,
  type CourseSummaryDto,
} from "../schemas/course-schemas";
import { CourseCapacityBar } from "./course-capacity-bar";
import styles from "./courses.module.css";

const SHIFT_TONE: Record<SchoolShift, string> = {
  Morning: styles.shiftMorning,
  Afternoon: styles.shiftAfternoon,
  FullDay: styles.shiftFullDay,
};

export function CourseCard({ course, index }: { course: CourseSummaryDto; index: number }) {
  const badges = courseTeacherBadges(course);
  const hasTutor = Boolean(course.tutorName);
  return (
    <Link
      href={courseHref(course.sectionId)}
      className={styles.card}
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
    >
      <div className={styles.cardHead}>
        <div className={styles.cardTitleBlock}>
          <h3 className={styles.cardTitle}>{course.label}</h3>
          <div className={styles.cardPills}>
            <span className={cn(styles.shiftPill, SHIFT_TONE[course.shift])}>
              {placementShiftLabel(course.shift)}
            </span>
            {course.isClosed && (
              <span className={styles.closedPill}>
                <Lock size={11} aria-hidden="true" />
                Cerrado
              </span>
            )}
          </div>
        </div>
        <span className={styles.cardArrow} aria-hidden="true">
          <ChevronRight size={17} />
        </span>
      </div>

      <CourseCapacityBar course={course} />

      <div className={styles.cardFoot}>
        <p className={cn(styles.tutorLine, !hasTutor && styles.tutorEmpty)}>
          <UserRound size={14} aria-hidden="true" />
          <span>{courseTutorLabel(course)}</span>
        </p>
        {badges.length > 0 && (
          <div className={styles.courseBadges}>
            {badges.map((badge) => (
              <span
                key={badge.label}
                className={cn(
                  styles.courseBadge,
                  badge.variant === "default"
                    ? styles.courseBadgePrimary
                    : styles.courseBadgeOutline,
                )}
              >
                {badge.label}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
