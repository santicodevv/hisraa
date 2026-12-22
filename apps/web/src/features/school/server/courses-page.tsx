import "server-only";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { serverApiFetch } from "@/lib/api/server-api";
import type { ProblemDetails } from "@/lib/api/types";
import { CourseDetailWorkspace } from "../courses/components/course-detail-workspace";
import { CourseListWorkspace } from "../courses/components/course-list-workspace";
import { courseDetailPath, courseListPath } from "../courses/api/courses-api";
import { getWorkingYear } from "./working-year";
import {
  COURSES_HREF,
  COURSES_PERMISSION,
  courseHref,
  localizeCourseProblem,
  resolveGradingSelection,
  type CourseGradingInitial,
  type CourseDetailDto,
  type CourseListDto,
} from "../courses/schemas/course-schemas";
import { getDominicanToday } from "../attendance/schemas/attendance-view";
import type { TeacherGradingWorkspaceDto } from "../grading/schemas/grading-types";
import { getAttendanceAccess } from "./attendance-access";
import { getGradingAccess } from "./grading-access";
import { canWriteModule, isModuleHidden } from "../modules/module-access";
import { TechnicalModuleProvider } from "../modules/technical-module-context";
import { getSchoolCapabilities, getSchoolContext, schoolViewKey } from "./school-context";

export interface SchoolCoursesPageProps {
  sectionId?: string | null;
  /** Pestaña y materia pedidas en la URL del detalle del curso. */
  tab?: string;
  subject?: string;
}

export async function SchoolCoursesPage({
  sectionId = null,
  tab,
  subject,
}: SchoolCoursesPageProps = {}) {
  const [context, working] = await Promise.all([getSchoolContext(), getWorkingYear()]);
  const { session, contextResult } = context;
  const canRead =
    contextResult?.ok === true && contextResult.data.permissions.includes(COURSES_PERMISSION);
  const fetchable = canRead && !!session;
  const attendance = {
    ...(fetchable && sectionId && contextResult?.ok
      ? await getAttendanceAccess(contextResult.data.permissions)
      : { canRead: false, canRecord: false }),
    today: getDominicanToday(),
  };
  const gradingCanRead =
    fetchable && sectionId && contextResult?.ok
      ? await getGradingAccess(contextResult.data.permissions)
      : false;
  // Promoción y recuperaciones pertenecen al módulo de matrículas.
  const capabilities = fetchable && sectionId ? await getSchoolCapabilities() : null;
  const promotionEnabled =
    !!capabilities?.ok && !isModuleHidden(capabilities.data.modules, "enrollments");
  const technicalHidden = capabilities?.ok
    ? isModuleHidden(capabilities.data.modules, "technical")
    : false;
  const technicalWritable = capabilities?.ok
    ? canWriteModule(capabilities.data.modules, "technical")
    : false;
  const detailResult =
    fetchable && sectionId
      ? await serverApiFetch<CourseDetailDto>(courseDetailPath(sectionId))
      : null;
  const selection =
    gradingCanRead && tab === "grading" && detailResult?.ok
      ? resolveGradingSelection(detailResult.data.subjects, subject)
      : null;
  const workspaceResult = selection
    ? await serverApiFetch<TeacherGradingWorkspaceDto>(
        `/api/tenant/grading?${new URLSearchParams({ teacherAssignmentId: selection.teacherAssignmentId })}`,
      )
    : null;
  const grading = {
    canRead: gradingCanRead,
    initial:
      selection && workspaceResult
        ? ({
            ...selection,
            workspace: workspaceResult.ok ? workspaceResult.data : null,
            problem: workspaceResult.ok
              ? null
              : { ...workspaceResult.problem, status: workspaceResult.status },
          } satisfies CourseGradingInitial)
        : null,
  };
  const listResult =
    fetchable && !sectionId
      ? await serverApiFetch<CourseListDto>(courseListPath(working.selectedYearId))
      : null;
  const result = detailResult ?? listResult;
  const problem: ProblemDetails | null =
    result && !result.ok
      ? localizeCourseProblem({ ...result.problem, status: result.status })
      : null;
  return (
    <SchoolPageAccess
      {...context}
      returnTo={sectionId ? courseHref(sectionId) : COURSES_HREF}
      activeTab="academic"
    >
      {session && contextResult?.ok ? (
        sectionId ? (
          <TechnicalModuleProvider hidden={technicalHidden} writable={technicalWritable}>
            <CourseDetailWorkspace
              key={schoolViewKey(["courses", sectionId], result, grading)}
              detail={detailResult?.ok ? detailResult.data : null}
              problem={problem}
              csrfToken={session.csrfToken}
              attendance={attendance}
              grading={grading}
              promotionEnabled={promotionEnabled}
            />
          </TechnicalModuleProvider>
        ) : (
          <CourseListWorkspace
            key={schoolViewKey(["courses"], result)}
            list={listResult?.ok ? listResult.data : null}
            problem={problem}
            canRead={canRead}
          />
        )
      ) : null}
    </SchoolPageAccess>
  );
}
