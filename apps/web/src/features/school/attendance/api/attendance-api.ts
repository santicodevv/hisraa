import { bffFetch } from "@/lib/api/bff-client";
import type { AttendanceBatchRecordResultDto } from "@/lib/api/types";
import type {
  RecordTeacherAttendanceRequest,
  CourseAttendanceSummaryDto,
  TeacherAttendanceCourseDto,
  TeacherAttendanceOverviewDto,
} from "../schemas/attendance-types";

export function fetchAttendanceSummary(
  teacherAssignmentId: string,
  startDate: string,
  endDate: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ teacherAssignmentId, startDate, endDate });
  return bffFetch<CourseAttendanceSummaryDto>(`tenant/attendance/summary?${query}`, { signal });
}

export function fetchAttendanceCourses(attendanceDate: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ attendanceDate });
  return bffFetch<TeacherAttendanceCourseDto[]>(`tenant/attendance/courses?${query}`, { signal });
}

export function fetchTeacherAttendance(
  teacherAssignmentId: string,
  attendanceDate: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ teacherAssignmentId, attendanceDate });
  return bffFetch<TeacherAttendanceOverviewDto>(`tenant/attendance?${query}`, { signal });
}

export function saveTeacherAttendance(payload: RecordTeacherAttendanceRequest, csrfToken: string) {
  return bffFetch<AttendanceBatchRecordResultDto>("tenant/attendance/batch", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}
