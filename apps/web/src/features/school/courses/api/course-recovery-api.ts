import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type {
  CourseRecoveryRowDto,
  CourseSubjectRecoveryDto,
  RecordCourseRecoveryRequest,
} from "../schemas/course-recovery-schemas";

const recoveriesPath = (sectionId: string, subjectId: string) =>
  `tenant/courses/${encodeURIComponent(sectionId)}/subjects/${encodeURIComponent(subjectId)}/recoveries`;

export async function fetchCourseSubjectRecoveries(
  sectionId: string,
  subjectId: string,
  signal?: AbortSignal,
): Promise<ApiResult<CourseSubjectRecoveryDto>> {
  return bffFetch<CourseSubjectRecoveryDto>(recoveriesPath(sectionId, subjectId), { signal });
}

export async function saveCourseSubjectRecovery(
  sectionId: string,
  subjectId: string,
  enrollmentId: string,
  payload: RecordCourseRecoveryRequest,
  csrfToken: string,
): Promise<ApiResult<CourseRecoveryRowDto>> {
  return bffFetch<CourseRecoveryRowDto>(
    `${recoveriesPath(sectionId, subjectId)}/${encodeURIComponent(enrollmentId)}`,
    { method: "PUT", body: payload, csrfToken },
  );
}
