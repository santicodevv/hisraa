"use client";
import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { AttendancePanel } from "../../attendance/components/attendance-panel";
import { useCourseAttendance } from "../hooks/use-course-attendance";
import type { CourseAttendanceAccess, CourseDetailDto } from "../schemas/course-schemas";
import styles from "./courses.module.css";

export interface CourseAttendanceTabProps {
  detail: CourseDetailDto;
  access: CourseAttendanceAccess;
  csrfToken: string;
  onDirtyChange: (dirty: boolean) => void;
  confirmDiscard: () => boolean;
}

export function CourseAttendanceTab({
  detail,
  access,
  csrfToken,
  onDirtyChange,
  confirmDiscard,
}: CourseAttendanceTabProps) {
  const s = useCourseAttendance(detail, access, csrfToken, confirmDiscard);
  if (!s.data || s.ownSubjects.length === 0)
    return (
      <div className={styles.emptySurface}>
        <EmptyState
          variant="school"
          className="animate-fade-in-up"
          title="Sin materias para pasar asistencia"
          description="Solo los docentes de este curso pasan asistencia de sus materias."
        />
      </div>
    );
  const selector =
    s.ownSubjects.length > 1 ? (
      <SegmentedControl
        name="attendance-subject"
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
    <AttendancePanel
      key={`${s.subjectId}:${s.data.attendanceDate}`}
      data={s.data}
      leading={selector}
      onDirtyChange={onDirtyChange}
    />
  );
}
