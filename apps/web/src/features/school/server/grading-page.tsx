import "server-only";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { serverApiFetch } from "@/lib/api/server-api";
import { getSchoolCapabilities, getSchoolContext, schoolViewKey } from "./school-context";
import { TeacherGradingWorkspace } from "../grading/components/teacher-grading-workspace";
import { gradingPeriod } from "../grading/schemas/grading-view";
import type {
  GradingCourseDto,
  TeacherGradingWorkspaceDto,
} from "../grading/schemas/grading-types";

export async function SchoolGradingPage({
  assignmentId = null,
  period = "P1",
  page = 1,
}: { assignmentId?: string | null; period?: string; page?: number } = {}) {
  const context = await getSchoolContext();
  const authenticated = Boolean(context.session && context.contextResult?.ok);
  const capabilities = authenticated ? await getSchoolCapabilities() : null;
  const canRead = Boolean(
    context.contextResult?.ok &&
    context.contextResult.data.permissions.includes("institution.grading.read") &&
    capabilities?.ok &&
    capabilities.data.modules.some((module) => module.code === "grading" && module.canRead),
  );
  const selectedPeriod = gradingPeriod(period);
  const [courses, workspace] = await Promise.all([
    canRead
      ? serverApiFetch<GradingCourseDto[]>("/api/tenant/grading/courses")
      : Promise.resolve(null),
    canRead && assignmentId
      ? serverApiFetch<TeacherGradingWorkspaceDto>(
          `/api/tenant/grading?${new URLSearchParams({ teacherAssignmentId: assignmentId, periodCode: selectedPeriod })}`,
        )
      : Promise.resolve(null),
  ]);
  const data = {
    assignmentId,
    period: selectedPeriod,
    page,
    courses: courses?.ok ? courses.data : null,
    workspace: workspace?.ok ? workspace.data : null,
    canRead,
    csrfToken: context.session?.csrfToken ?? "",
    initialProblem:
      capabilities && !capabilities.ok
        ? capabilities.problem
        : courses && !courses.ok
          ? { ...courses.problem, status: courses.status }
          : workspace && !workspace.ok
            ? { ...workspace.problem, status: workspace.status }
            : null,
  };
  return (
    <SchoolPageAccess
      {...context}
      returnTo={assignmentId ? `/grading/${assignmentId}?period=${selectedPeriod}` : "/grading"}
      activeTab="grading"
    >
      {authenticated && (
        <TeacherGradingWorkspace
          key={schoolViewKey(["grading", assignmentId ?? ""], data)}
          data={data}
        />
      )}
    </SchoolPageAccess>
  );
}
