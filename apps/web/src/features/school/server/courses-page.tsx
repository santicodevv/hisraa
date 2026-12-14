import "server-only";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { serverApiFetch } from "@/lib/api/server-api";
import type { ProblemDetails } from "@/lib/api/types";
import { CourseDetailWorkspace } from "../courses/components/course-detail-workspace";
import { CourseListWorkspace } from "../courses/components/course-list-workspace";
import { courseDetailPath, courseListPath } from "../courses/api/courses-api";
import {
  COURSES_HREF,
  COURSES_PERMISSION,
  courseHref,
  localizeCourseProblem,
  type CourseDetailDto,
  type CourseListDto,
} from "../courses/schemas/course-schemas";
import { getDominicanToday } from "../attendance/schemas/attendance-view";
import { getAttendanceAccess } from "./attendance-access";
import { getSchoolContext, schoolViewKey } from "./school-context";

export async function SchoolCoursesPage({ sectionId = null }: { sectionId?: string | null } = {}) {
  const context = await getSchoolContext();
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
  const detailResult =
    fetchable && sectionId
      ? await serverApiFetch<CourseDetailDto>(courseDetailPath(sectionId))
      : null;
  const listResult =
    fetchable && !sectionId ? await serverApiFetch<CourseListDto>(courseListPath()) : null;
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
          <CourseDetailWorkspace
            key={schoolViewKey(["courses", sectionId], result)}
            detail={detailResult?.ok ? detailResult.data : null}
            problem={problem}
            csrfToken={session.csrfToken}
            attendance={attendance}
          />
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
