import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type {
  CoursePromotionDto,
  SavePromotionDecisionRequest,
} from "../schemas/course-promotion-schemas";

const promotionPath = (sectionId: string) =>
  `tenant/courses/${encodeURIComponent(sectionId)}/promotion`;
const decisionPath = (sectionId: string, enrollmentId: string) =>
  `${promotionPath(sectionId)}/${encodeURIComponent(enrollmentId)}`;

export async function fetchCoursePromotion(
  sectionId: string,
  signal?: AbortSignal,
): Promise<ApiResult<CoursePromotionDto>> {
  return bffFetch<CoursePromotionDto>(promotionPath(sectionId), { signal });
}

export async function saveCoursePromotionDecision(
  sectionId: string,
  enrollmentId: string,
  payload: SavePromotionDecisionRequest,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(decisionPath(sectionId, enrollmentId), {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

export async function clearCoursePromotionDecision(
  sectionId: string,
  enrollmentId: string,
  csrfToken: string,
): Promise<ApiResult<void>> {
  return bffFetch<void>(decisionPath(sectionId, enrollmentId), {
    method: "DELETE",
    csrfToken,
  });
}
