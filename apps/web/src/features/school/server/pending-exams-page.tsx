import "server-only";
import { SchoolPageAccess } from "@/components/school/school-page-access";
import { serverApiFetch } from "@/lib/api/server-api";
import type { ProblemDetails } from "@/lib/api/types";
import { pendingExamListPath } from "../pending-exams/api/pending-exams-api";
import { PendingExamsWorkspace } from "../pending-exams/components/pending-exams-workspace";
import {
  PENDING_EXAMS_HREF,
  PENDING_EXAMS_PERMISSION,
  type PendingExamListDto,
} from "../pending-exams/schemas/pending-exam-schemas";
import { getSchoolContext, schoolViewKey } from "./school-context";
import { getWorkingYear } from "./working-year";

export async function SchoolPendingExamsPage() {
  const [context, working] = await Promise.all([getSchoolContext(), getWorkingYear()]);
  const { session, contextResult } = context;
  const canRead =
    contextResult?.ok === true && contextResult.data.permissions.includes(PENDING_EXAMS_PERMISSION);
  const result =
    canRead && session
      ? await serverApiFetch<PendingExamListDto>(
          pendingExamListPath({ academicYearId: working.selectedYearId, page: 1 }),
        )
      : null;
  const problem: ProblemDetails | null =
    result && !result.ok ? { ...result.problem, status: result.status } : null;
  return (
    <SchoolPageAccess {...context} returnTo={PENDING_EXAMS_HREF} activeTab="academic">
      {session && contextResult?.ok ? (
        <PendingExamsWorkspace
          key={schoolViewKey(["pending-exams"], result)}
          list={result?.ok ? result.data : null}
          problem={problem}
          canRead={canRead}
          csrfToken={session.csrfToken}
        />
      ) : null}
    </SchoolPageAccess>
  );
}
