import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import {
  pendingExamQueryString,
  type CarriedSubjectResultDto,
  type PendingExamListDto,
  type PendingExamListQuery,
} from "../schemas/pending-exam-schemas";

export function pendingExamListPath(query: PendingExamListQuery) {
  return `/api/tenant/pending-exams?${pendingExamQueryString(query)}`;
}

export function fetchPendingExams(
  query: PendingExamListQuery,
): Promise<ApiResult<PendingExamListDto>> {
  return bffFetch<PendingExamListDto>(`tenant/pending-exams?${pendingExamQueryString(query)}`);
}

export function recordPendingExamScore(
  payload: { sourceEnrollmentId: string; subjectId: string; examScore: number },
  csrfToken: string,
): Promise<ApiResult<CarriedSubjectResultDto>> {
  return bffFetch<CarriedSubjectResultDto>("tenant/pending-exams/score", {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

export function grantPendingExamRetry(
  payload: { sourceEnrollmentId: string; subjectId: string; reason: string },
  csrfToken: string,
): Promise<ApiResult<CarriedSubjectResultDto>> {
  return bffFetch<CarriedSubjectResultDto>("tenant/pending-exams/retry", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}
