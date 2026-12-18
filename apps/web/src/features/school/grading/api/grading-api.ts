import { bffFetch } from "@/lib/api/bff-client";
import type { GradesBatchRecordResultDto, RecordSectionGradesBatchRequest } from "@/lib/api/types";
import type { TeacherGradingWorkspaceDto } from "../schemas/grading-types";

/** Sin período: el servidor abre el primero de P1–P4 que aún no está publicado. */
export const getTeacherGrades = (teacherAssignmentId: string, signal?: AbortSignal) =>
  bffFetch<TeacherGradingWorkspaceDto>(
    `tenant/grading?${new URLSearchParams({ teacherAssignmentId })}`,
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
