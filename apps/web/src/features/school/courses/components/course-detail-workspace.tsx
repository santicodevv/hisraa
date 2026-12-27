"use client";
import Link from "next/link";
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react";
import { ProblemAlert } from "@/components/api/problem-alert";
import { EmptyState } from "@/components/shared/empty-state";
import { DatePicker } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { placementShiftLabel } from "../../enrollments/schemas/placement-schemas";
import { useCourseDetail } from "../hooks/use-course-detail";
import { useCourseGrading } from "../hooks/use-course-grading";
import { useCoursePlacement } from "../hooks/use-course-placement";
import { useCourseStudentActions } from "../hooks/use-course-student-actions";
import { canSeePromotionTab } from "../schemas/course-promotion-schemas";
import {
  COURSES_HREF,
  courseRemainingSeats,
  courseStudentsLabel,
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
  /** El módulo de matrículas está contratado (Promoción depende de él). */
  promotionEnabled?: boolean;
}

export function CourseDetailWorkspace({
  detail,
  problem,
  csrfToken,
  attendance,
  grading,
  promotionEnabled = true,
}: CourseDetailWorkspaceProps) {
  const s = useCourseDetail(
    detail,
    attendance.canRead,
    grading.canRead,
    promotionEnabled && !!detail && canSeePromotionTab(detail.course, detail.canManageStudents),
    attendance.today,
  );
  const gradingState = useCourseGrading(detail, grading, csrfToken, s.confirmDiscard);
  const placement = useCoursePlacement(detail, csrfToken, s.refresh);
  const actions = useCourseStudentActions(detail, csrfToken, s.refresh);
  const back = (
    <Link href={COURSES_HREF} className={styles.backLink}>
      <ArrowLeft size={14} aria-hidden="true" />
      Volver a Cursos
    </Link>
  );
  if (!detail)
    return (
      <div className={styles.workspace}>
        {back}
        {problem && <ProblemAlert problem={problem} />}
        <div className={styles.emptySurface}>
          <EmptyState
            variant="school"
            className="animate-fade-in-up"
            title="No encontramos este curso"
            description="Puede que no exista o que no tengas acceso a él."
          />
        </div>
      </div>
    );
  const { course } = detail;
  const isPromotion = s.tab === "promotion";
  const showAttendanceControls =
    s.tab === "attendance" && attendance.canRead && s.ownAttendanceSubjects.length > 0;
  const showGradingControls =
    s.tab === "grading" && grading.canRead && gradingState.selectedSubject !== null;
  const capacityText =
    courseRemainingSeats(course) === 0
      ? `${courseStudentsLabel(course)} (Completo)`
      : courseStudentsLabel(course);
  const subtitle = [
    `Año escolar ${course.academicYearCode}`,
    placementShiftLabel(course.shift),
    courseTutorLabel(course),
    capacityText,
  ].join(" · ");
  return (
    <div className={styles.workspace} aria-busy={s.refreshing}>
      <header className={styles.detailHeader}>
        <div className={styles.detailHeaderMain}>
          {back}
          <div className={styles.detailTitleRow}>
            <h1 className={styles.detailTitle}>
              {isPromotion ? (
                <>
                  <span className={styles.pLongLabel}>
                    Promoción · {course.label} · {course.academicYearCode}
                  </span>
                  <span className={styles.pShortLabel}>{course.label}</span>
                </>
              ) : (
                course.label
              )}
            </h1>
            {course.isClosed && (
              <span className={styles.closedPill}>
                <Lock size={11} aria-hidden="true" />
                Año cerrado
              </span>
            )}
            {(course.isTutor || course.isLeader) && (
              <span className={styles.tutorRoleChip}>
                <ShieldCheck size={12} aria-hidden="true" />
                Eres el tutor del curso
              </span>
            )}
          </div>
          <p className={styles.detailSubtitle}>{subtitle}</p>
        </div>
        {showAttendanceControls && (
          <div className={styles.headControls}>
            {s.ownAttendanceSubjects.length > 1 && (
              <div className={styles.headSubject}>
                <Select
                  name="attendance-subject"
                  aria-label="Materia"
                  value={s.attendanceSubjectId ?? ""}
                  onValueChange={s.changeAttendanceSubject}
                  options={s.ownAttendanceSubjects.map((subject) => ({
                    value: subject.teacherAssignmentId,
                    label: subject.subjectName,
                  }))}
                />
              </div>
            )}
            <div className={styles.headDate}>
              <DatePicker
                aria-label="Fecha de asistencia"
                value={s.attendanceDate}
                max={attendance.today}
                allowClear={false}
                onValueChange={s.changeAttendanceDate}
              />
            </div>
          </div>
        )}
        {showGradingControls && (
          <div className={styles.headControls}>
            {gradingState.availableSubjects.length > 1 ? (
              <div className={styles.headSubject}>
                <Select
                  name="grading-subject"
                  aria-label="Materia"
                  value={gradingState.subjectId ?? ""}
                  onValueChange={gradingState.selectSubject}
                  options={gradingState.availableSubjects.map((subject) => ({
                    value: subject.teacherAssignmentId,
                    label: subject.subjectName,
                  }))}
                />
              </div>
            ) : (
              <span className={styles.headSubjectName}>
                {gradingState.selectedSubject?.subjectName}
              </span>
            )}
          </div>
        )}
      </header>

      <nav aria-label="Secciones del curso" className={styles.detailTabs} role="tablist">
        {s.tabs.map(({ value, label }) => {
          const active = s.tab === value;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active}
              className={styles.detailTab}
              onClick={() => s.changeTab(value)}
            >
              {label}
            </button>
          );
        })}
      </nav>

      <div key={s.tab} className="animate-fade-in-up min-w-0">
        {s.tab === "students" ? (
          <CourseStudentsTab detail={detail} state={s} placement={placement} actions={actions} />
        ) : s.tab === "attendance" ? (
          <CourseAttendanceTab
            detail={detail}
            access={attendance}
            csrfToken={csrfToken}
            subjectId={s.attendanceSubjectId}
            date={s.attendanceDate}
            onDirtyChange={s.setUnsaved}
          />
        ) : s.tab === "grading" ? (
          <CourseGradingTab
            detail={detail}
            state={gradingState}
            csrfToken={csrfToken}
            onDirtyChange={s.setUnsaved}
          />
        ) : s.tab === "promotion" ? (
          <CoursePromotionTab course={course} csrfToken={csrfToken} />
        ) : (
          <CourseSubjectsTab subjects={detail.subjects} technicalTracks={detail.technicalTracks} />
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
