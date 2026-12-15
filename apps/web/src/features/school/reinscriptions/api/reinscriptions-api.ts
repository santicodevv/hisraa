import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type {
  CarriedSubjectDto,
  SavePendingExamRequest,
  ReinscriptionOverviewDto,
  ReinscriptionRuleDto,
  ReinscriptionSubjectDto,
  SaveSubjectRecoveryRequest,
  UpdateReinscriptionRuleRequest,
  SaveReinscriptionsRequest,
  SaveReinscriptionsResultDto,
} from "../schemas/reinscription-schemas";

const base = "tenant/reinscriptions";

export async function fetchReinscriptionRule(): Promise<ApiResult<ReinscriptionRuleDto>> {
  return bffFetch<ReinscriptionRuleDto>(`${base}/rule`);
}

export async function updateReinscriptionRule(
  payload: UpdateReinscriptionRuleRequest,
  csrfToken: string,
): Promise<ApiResult<ReinscriptionRuleDto>> {
  return bffFetch<ReinscriptionRuleDto>(`${base}/rule`, {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

export async function fetchReinscriptionOverview(
  sourceAcademicYearId: string,
  targetAcademicYearId: string,
): Promise<ApiResult<ReinscriptionOverviewDto>> {
  const query = new URLSearchParams({ sourceAcademicYearId, targetAcademicYearId });
  return bffFetch<ReinscriptionOverviewDto>(`${base}?${query.toString()}`);
}

export async function saveReinscriptions(
  payload: SaveReinscriptionsRequest,
  csrfToken: string,
): Promise<ApiResult<SaveReinscriptionsResultDto>> {
  return bffFetch<SaveReinscriptionsResultDto>(base, { method: "POST", body: payload, csrfToken });
}

export async function saveSubjectRecovery(
  payload: SaveSubjectRecoveryRequest,
  csrfToken: string,
): Promise<ApiResult<ReinscriptionSubjectDto>> {
  return bffFetch<ReinscriptionSubjectDto>(`${base}/recoveries`, {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}

export async function savePendingExam(
  payload: SavePendingExamRequest,
  csrfToken: string,
): Promise<ApiResult<CarriedSubjectDto>> {
  return bffFetch<CarriedSubjectDto>(`${base}/pending-exams`, {
    method: "PUT",
    body: payload,
    csrfToken,
  });
}
