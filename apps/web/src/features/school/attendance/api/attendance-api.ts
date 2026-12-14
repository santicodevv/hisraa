import { bffFetch } from "@/lib/api/bff-client";
import type { AttendanceBatchRecordResultDto } from "@/lib/api/types";
import type {
  RecordTeacherAttendanceRequest,
  TeacherAttendanceOverviewDto,
} from "../schemas/attendance-types";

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
