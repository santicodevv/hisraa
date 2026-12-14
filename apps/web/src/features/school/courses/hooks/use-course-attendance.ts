"use client";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { isAttendanceDate } from "../../attendance/schemas/attendance-view";
import type { AttendanceWorkspaceData } from "../../attendance/schemas/attendance-types";
import {
  attendanceCourseFor,
  ownCourseSubjects,
  type CourseAttendanceAccess,
  type CourseDetailDto,
} from "../schemas/course-schemas";

function validDate(value: string | null, today: string) {
  return value && isAttendanceDate(value) && value <= today ? value : today;
}

/** Materia y fecha seleccionadas, sincronizadas con ?subject=&date= de la URL. */
export function useCourseAttendance(
  detail: CourseDetailDto,
  access: CourseAttendanceAccess,
  csrfToken: string,
  confirmDiscard: () => boolean,
) {
  const search = useSearchParams();
  const ownSubjects = useMemo(() => ownCourseSubjects(detail.subjects), [detail.subjects]);
  const [subjectId, setSubjectId] = useState<string | null>(() => {
    const requested = search.get("subject");
    return (
      ownSubjects.find((subject) => subject.teacherAssignmentId === requested)
        ?.teacherAssignmentId ??
      ownSubjects[0]?.teacherAssignmentId ??
      null
    );
  });
  const [date, setDate] = useState(() => validDate(search.get("date"), access.today));
  const subject = ownSubjects.find((item) => item.teacherAssignmentId === subjectId) ?? null;
  const data: AttendanceWorkspaceData | null = useMemo(
    () =>
      subject
        ? {
            course: attendanceCourseFor(detail.course, subject),
            attendanceDate: date,
            today: access.today,
            overview: null,
            canRead: access.canRead,
            canRecord: access.canRecord,
            csrfToken,
          }
        : null,
    [subject, detail.course, date, access, csrfToken],
  );
  function selectSubject(value: string) {
    if (value === subjectId || !confirmDiscard()) return;
    const params = new URLSearchParams(window.location.search);
    const nextDate = validDate(params.get("date"), access.today);
    params.set("subject", value);
    window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
    setDate(nextDate);
    setSubjectId(value);
  }
  return { ownSubjects, subjectId, data, selectSubject };
}
