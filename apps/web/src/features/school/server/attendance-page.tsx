import "server-only";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { AttendanceWorkspace } from "../attendance/components/attendance-workspace";
import {
  attendanceHref,
  getDominicanToday,
  isAttendanceDate,
} from "../attendance/schemas/attendance-view";
import type {
  AttendanceWorkspaceData,
  TeacherAttendanceCourseDto,
  TeacherAttendanceOverviewDto,
} from "../attendance/schemas/attendance-types";
import { serverApiFetch } from "@/lib/api/server-api";
import { getSchoolCapabilities, getSchoolContext, schoolViewKey } from "./school-context";

export async function SchoolAttendancePage({
  teacherAssignmentId = null,
  attendanceDate,
}: { teacherAssignmentId?: string | null; attendanceDate?: string } = {}) {
  const context = await getSchoolContext();
  const today = getDominicanToday();
  const date = attendanceDate && isAttendanceDate(attendanceDate) ? attendanceDate : today;
  const permissions = context.contextResult?.ok ? context.contextResult.data.permissions : [];
  const capabilities =
    context.session && context.contextResult?.ok ? await getSchoolCapabilities() : null;
  const attendanceModule = capabilities?.ok
    ? capabilities.data.modules.find((item) => item.code === "attendance")
    : null;
  const canRead =
    permissions.includes("institution.attendance.read") && attendanceModule?.canRead === true;
  const canRecord =
    canRead &&
    permissions.includes("institution.attendance.record") &&
    attendanceModule?.canWrite === true;
  const query = new URLSearchParams({ attendanceDate: date });
  const [courses, overview] = await Promise.all([
    canRead
      ? serverApiFetch<TeacherAttendanceCourseDto[]>(`/api/tenant/attendance/courses?${query}`)
      : Promise.resolve(null),
    canRead && teacherAssignmentId
      ? serverApiFetch<TeacherAttendanceOverviewDto>(
          `/api/tenant/attendance?${new URLSearchParams({ teacherAssignmentId, attendanceDate: date })}`,
        )
      : Promise.resolve(null),
  ]);
  const data: AttendanceWorkspaceData = {
    teacherAssignmentId,
    attendanceDate: date,
    today,
    courses: courses?.ok ? courses.data : null,
    overview: overview?.ok ? overview.data : null,
    initialProblem:
      capabilities && !capabilities.ok
        ? capabilities.problem
        : courses && !courses.ok
          ? { ...courses.problem, status: courses.status }
          : overview && !overview.ok
            ? { ...overview.problem, status: overview.status }
            : null,
    canRead,
    canRecord,
    csrfToken: context.session?.csrfToken ?? "",
  };
  return (
    <SchoolPageAccess
      {...context}
      returnTo={attendanceHref(teacherAssignmentId, date)}
      activeTab="attendance"
    >
      {context.session && context.contextResult?.ok && (
        <AttendanceWorkspace
          key={schoolViewKey(["attendance", teacherAssignmentId ?? ""], data)}
          data={data}
        />
      )}
    </SchoolPageAccess>
  );
}
