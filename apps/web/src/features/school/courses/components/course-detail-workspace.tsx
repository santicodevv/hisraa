"use client";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { placementShiftLabel } from "../../enrollments/schemas/placement-schemas";
import { useCourseDetail } from "../hooks/use-course-detail";
import { useCoursePlacement } from "../hooks/use-course-placement";
import { useCourseStudentActions } from "../hooks/use-course-student-actions";
import { canSeePromotionTab } from "../schemas/course-promotion-schemas";
import {
  COURSES_HREF,
  courseTutorLabel,
  type CourseAttendanceAccess,
  type CourseGradingAccess,
  type CourseDetailDto,
} from "../schemas/course-schemas";
import type { ProblemDetails } from "@/lib/api/types";
import { CourseAttendanceTab } from "./course-attendance-tab";
import { CourseAddStudentsPanel } from "./course-add-students-panel";
import { CourseGradingTab } from "./course-grading-tab";
import { CoursePromotionTab } from "./course-promotion-tab";
import { CourseCapacityBar } from "./course-capacity-bar";
import { CourseStatusPanel } from "./course-status-panel";
import { CourseStudentsTab } from "./course-students-tab";
import { CourseSubjectsTab } from "./course-subjects-tab";
import { CourseTransferPanel } from "./course-transfer-panel";
import styles from "./courses.module.css";

export interface CourseDetailWorkspaceProps {
  detail: CourseDetailDto | null;
  problem: ProblemDetails | null;
  csrfToken: string;
  attendance: CourseAttendanceAccess;
  grading: CourseGradingAccess;
}

export function CourseDetailWorkspace({
  detail,
  problem,
  csrfToken,
  attendance,
  grading,
}: CourseDetailWorkspaceProps) {
  const s = useCourseDetail(
    detail,
    attendance.canRead,
    grading.canRead,
    !!detail && canSeePromotionTab(detail.course, detail.canManageStudents),
  );
  const placement = useCoursePlacement(detail, csrfToken, s.refresh);
  const actions = useCourseStudentActions(detail, csrfToken, s.refresh);
  const back = (
    <Link href={COURSES_HREF} className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" />
      Cursos
    </Link>
  );
  if (!detail)
    return (
      <div className={styles.workspace}>
        {back}
        {problem && <ProblemAlert problem={problem} />}
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          title="No encontramos este curso"
          description="Puede que no exista o que no tengas acceso a él."
        />
      </div>
    );
  const { course } = detail;
  return (
    <div className={styles.workspace} aria-busy={s.refreshing}>
      <header className="flex flex-col gap-3">
        {back}
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 basis-full lg:flex-1 lg:basis-0">
            <h1 className="text-school-page">{course.label}</h1>
            <div className={styles.facts}>
              <span>Año escolar {course.academicYearCode}</span>
              <span>{placementShiftLabel(course.shift)}</span>
              <span>{courseTutorLabel(course)}</span>
              {course.isClosed && <Badge variant="secondary">Año cerrado</Badge>}
              {(course.isTutor || course.isLeader) && (
                <Badge variant="default">Eres el tutor del curso</Badge>
              )}
            </div>
          </div>
          <div className={styles.headCapacity}>
            <CourseCapacityBar course={course} />
          </div>
        </div>
      </header>
      <SegmentedControl
        name="course-tab"
        label="Secciones del curso"
        value={s.tab}
        onValueChange={s.changeTab}
        options={s.tabs.map(({ value, label }) => ({ value, label }))}
      />
      <div key={s.tab} className="animate-fade-in-up">
        {s.tab === "students" ? (
          <CourseStudentsTab detail={detail} state={s} placement={placement} actions={actions} />
        ) : s.tab === "attendance" ? (
          <CourseAttendanceTab
            detail={detail}
            access={attendance}
            csrfToken={csrfToken}
            onDirtyChange={s.setUnsaved}
            confirmDiscard={s.confirmDiscard}
          />
        ) : s.tab === "grading" ? (
          <CourseGradingTab
            detail={detail}
            access={grading}
            csrfToken={csrfToken}
            onDirtyChange={s.setUnsaved}
            confirmDiscard={s.confirmDiscard}
          />
        ) : s.tab === "promotion" ? (
          <CoursePromotionTab sectionId={course.sectionId} csrfToken={csrfToken} />
        ) : (
          <CourseSubjectsTab subjects={detail.subjects} />
        )}
      </div>
      {placement.open && <CourseAddStudentsPanel course={course} state={placement} />}
      {actions.transferTarget && (
        <CourseTransferPanel targets={detail.transferTargets} state={actions} />
      )}
      {actions.statusTarget && <CourseStatusPanel state={actions} />}
    </div>
  );
}
