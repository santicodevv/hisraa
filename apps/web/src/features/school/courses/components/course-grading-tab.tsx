"use client";
import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { GradingPanel } from "../../grading/components/grading-panel";
import { useCourseGrading, type CourseGradingMode } from "../hooks/use-course-grading";
import type { CourseDetailDto, CourseGradingAccess } from "../schemas/course-schemas";
import { CourseRecoveryPanel } from "./course-recovery-panel";
import styles from "./courses.module.css";

export interface CourseGradingTabProps {
  detail: CourseDetailDto;
  access: CourseGradingAccess;
  csrfToken: string;
  onDirtyChange: (dirty: boolean) => void;
  confirmDiscard: () => boolean;
}

export function CourseGradingTab({
  detail,
  access,
  csrfToken,
  onDirtyChange,
  confirmDiscard,
}: CourseGradingTabProps) {
  const s = useCourseGrading(detail, access, csrfToken, confirmDiscard);
  if (!s.selectedSubject)
    return (
      <div className={styles.emptySurface}>
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          title="Sin materias para calificar"
          description="Solo los docentes de este curso registran calificaciones de sus materias."
        />
      </div>
    );
  const selector =
    s.availableSubjects.length > 1 ? (
      <SegmentedControl
        name="grading-subject"
        label="Materia"
        value={s.subjectId ?? ""}
        onValueChange={s.selectSubject}
        options={s.availableSubjects.map((subject) => ({
          value: subject.teacherAssignmentId,
          label: subject.subjectName,
        }))}
      />
    ) : (
      <span className="text-school-small text-school-secondary font-medium">
        {s.availableSubjects[0].subjectName}
      </span>
    );
  const modeBar = !s.recoveryOnly && (
    <div className={styles.gradingModeBar} role="tablist" aria-label="Modo de calificación">
      {(
        [
          { value: "periods", label: "Períodos (P1–P4)" },
          { value: "recovery", label: "Recuperación" },
        ] as const
      ).map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={s.mode === option.value}
          className={styles.gradingModeBtn}
          data-active={s.mode === option.value}
          onClick={() => s.changeMode(option.value as CourseGradingMode)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
  return (
    <div className="space-y-4">
      {modeBar}
      {s.mode === "recovery" ? (
        <CourseRecoveryPanel
          key={s.selectedSubject.subjectId}
          sectionId={detail.course.sectionId}
          subjectId={s.selectedSubject.subjectId}
          subjectName={s.selectedSubject.subjectName}
          csrfToken={csrfToken}
          leading={selector}
        />
      ) : (
        s.data && (
          <GradingPanel
            key={s.subjectId}
            data={s.data}
            leading={selector}
            periodHref={s.periodHref}
            onDirtyChange={onDirtyChange}
          />
        )
      )}
    </div>
  );
}
