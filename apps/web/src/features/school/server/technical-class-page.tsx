import "server-only";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { serverApiFetch } from "@/lib/api/server-api";
import { getDominicanToday } from "../attendance/schemas/attendance-view";
import { technicalClassPath } from "../courses/api/courses-api";
import { TechnicalClassWorkspace } from "../courses/components/technical-class-workspace";
import {
  COURSES_PERMISSION,
  localizeCourseProblem,
  type CourseGradingInitial,
} from "../courses/schemas/course-schemas";
import {
  technicalClassHref,
  type TechnicalClassDetailDto,
} from "../courses/schemas/technical-class";
import type { TeacherGradingWorkspaceDto } from "../grading/schemas/grading-types";
import { canWriteModule } from "../modules/module-access";
import { getAttendanceAccess } from "./attendance-access";
import { getGradingAccess } from "./grading-access";
import { getSchoolCapabilities, getSchoolContext, schoolViewKey } from "./school-context";

/** Clase técnica del docente. Sin el módulo de técnicas el backend responde que no existe. */
export async function SchoolTechnicalClassPage({
  assignmentId,
  tab,
}: {
  assignmentId: string;
  tab?: string;
}) {
  const context = await getSchoolContext();
  const { session, contextResult } = context;
  const permissions = contextResult?.ok ? contextResult.data.permissions : [];
  const result =
    session && permissions.includes(COURSES_PERMISSION)
      ? await serverApiFetch<TechnicalClassDetailDto>(technicalClassPath(assignmentId))
      : null;
  const available = result?.ok === true;
  const [attendance, canReadGrading, capabilities] = available
    ? await Promise.all([
        getAttendanceAccess(permissions),
        getGradingAccess(permissions),
        getSchoolCapabilities(),
      ])
    : [{ canRead: false, canRecord: false }, false, null];
  const technicalWritable =
    capabilities?.ok === true && canWriteModule(capabilities.data.modules, "technical");
  const workspace =
    canReadGrading && tab === "grading"
      ? await serverApiFetch<TeacherGradingWorkspaceDto>(
          `/api/tenant/grading?${new URLSearchParams({ teacherAssignmentId: assignmentId })}`,
        )
      : null;
  const initial: CourseGradingInitial | null = workspace && {
    teacherAssignmentId: assignmentId,
    workspace: workspace.ok ? workspace.data : null,
    problem: workspace.ok ? null : { ...workspace.problem, status: workspace.status },
  };
  return (
    <SchoolPageAccess {...context} returnTo={technicalClassHref(assignmentId)} activeTab="academic">
      {session && contextResult?.ok ? (
        <TechnicalClassWorkspace
          key={schoolViewKey(["technical-class", assignmentId], result, initial)}
          detail={available ? result.data : null}
          problem={
            result && !result.ok
              ? localizeCourseProblem({ ...result.problem, status: result.status })
              : null
          }
          csrfToken={session.csrfToken}
          attendance={{
            canRead: attendance.canRead,
            canRecord: attendance.canRecord && technicalWritable,
            today: getDominicanToday(),
          }}
          grading={{ canRead: canReadGrading, initial }}
        />
      ) : null}
    </SchoolPageAccess>
  );
}
