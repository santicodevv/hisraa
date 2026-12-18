"use client";
import { EmptyState } from "@/components/shared/empty-state";
import { AttendancePanel } from "../../attendance/components/attendance-panel";
import type { AttendanceWorkspaceData } from "../../attendance/schemas/attendance-types";
import {
  attendanceCourseFor,
  ownCourseSubjects,
  type CourseAttendanceAccess,
  type CourseDetailDto,
} from "../schemas/course-schemas";
import styles from "./courses.module.css";

export interface CourseAttendanceTabProps {
  detail: CourseDetailDto;
  access: CourseAttendanceAccess;
  csrfToken: string;
  subjectId: string | null;
  date: string;
  onDirtyChange: (dirty: boolean) => void;
}

export function CourseAttendanceTab({
  detail,
  access,
  csrfToken,
  subjectId,
  date,
  onDirtyChange,
}: CourseAttendanceTabProps) {
  const ownSubjects = ownCourseSubjects(detail.subjects);
  const subject =
    ownSubjects.find((item) => item.teacherAssignmentId === subjectId) ?? ownSubjects[0] ?? null;
  if (!subject || ownSubjects.length === 0)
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
  const data: AttendanceWorkspaceData = {
    course: attendanceCourseFor(detail.course, subject),
    attendanceDate: date,
    today: access.today,
    overview: null,
    canRead: access.canRead,
    canRecord: access.canRecord,
    csrfToken,
  };
  const leading =
    ownSubjects.length === 1 ? (
      <span className="text-school-small text-school-secondary font-medium">
        {subject.subjectName}
      </span>
    ) : undefined;
  return (
    <AttendancePanel
      key={`${subject.teacherAssignmentId}:${date}`}
      data={data}
      leading={leading}
      showDatePicker={false}
      onDirtyChange={onDirtyChange}
    />
  );
}
