"use client";
import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { GradingPanel } from "../../grading/components/grading-panel";
import { useCourseGrading } from "../hooks/use-course-grading";
import type { CourseDetailDto, CourseGradingAccess } from "../schemas/course-schemas";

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
  if (!s.data || s.ownSubjects.length === 0)
    return (
      <EmptyState
        variant="school"
        className="animate-fade-in-up"
        title="Sin materias para calificar"
        description="Solo los docentes de este curso registran calificaciones de sus materias."
      />
    );
  const selector =
    s.ownSubjects.length > 1 ? (
      <SegmentedControl
        name="grading-subject"
        label="Materia"
        value={s.subjectId ?? ""}
        onValueChange={s.selectSubject}
        options={s.ownSubjects.map((subject) => ({
          value: subject.teacherAssignmentId,
          label: subject.subjectName,
        }))}
      />
    ) : (
      <span className="text-school-small text-school-secondary font-medium">
        {s.ownSubjects[0].subjectName}
      </span>
    );
  return (
    <GradingPanel
      key={s.subjectId}
      data={s.data}
      leading={selector}
      periodHref={s.periodHref}
      onDirtyChange={onDirtyChange}
    />
  );
}
