import { bffFetch } from "@/lib/api/bff-client";
import type { GradesBatchRecordResultDto, RecordSectionGradesBatchRequest } from "@/lib/api/types";
import type { GradingCourseDto, TeacherGradingWorkspaceDto } from "../schemas/grading-types";

export const getGradingCourses = (signal?: AbortSignal) =>
  bffFetch<GradingCourseDto[]>("tenant/grading/courses", { signal });
export const getTeacherGrades = (
  teacherAssignmentId: string,
  periodCode: string,
  signal?: AbortSignal,
) =>
  bffFetch<TeacherGradingWorkspaceDto>(
    `tenant/grading?${new URLSearchParams({ teacherAssignmentId, periodCode })}`,
    { signal },
  );
export const saveTeacherGrades = (
  body: RecordSectionGradesBatchRequest & { teacherAssignmentId: string },
  csrfToken: string,
) =>
  bffFetch<GradesBatchRecordResultDto>("tenant/grading/entries/batch", {
    method: "POST",
    body,
    csrfToken,
  });
export const publishGradingPeriod = (
  assignmentId: string,
  period: string,
  evaluationPolicyVersionId: string,
  csrfToken: string,
) =>
  bffFetch<unknown>(
    `tenant/grading/courses/${encodeURIComponent(assignmentId)}/periods/${encodeURIComponent(period)}/publish`,
    { method: "POST", body: { evaluationPolicyVersionId }, csrfToken },
  );
export const reopenGradingPeriod = (
  assignmentId: string,
  period: string,
  reason: string,
  csrfToken: string,
) =>
  bffFetch<unknown>(
    `tenant/grading/courses/${encodeURIComponent(assignmentId)}/periods/${encodeURIComponent(period)}/reopen`,
    { method: "POST", body: { reason }, csrfToken },
  );
