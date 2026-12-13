import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type {
  AdmissionApplicationDto,
  AdmissionStatus,
  DocumentRequirementDto,
  UpsertAdmissionRequest,
} from "../schemas/admission-schemas";

const base = "tenant/admissions";
const byId = (id: string) => `${base}/${encodeURIComponent(id)}`;

export async function fetchAdmissions(
  status?: AdmissionStatus,
): Promise<ApiResult<AdmissionApplicationDto[]>> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return bffFetch<AdmissionApplicationDto[]>(base + query);
}

export async function fetchAdmissionDocumentRequirements(): Promise<
  ApiResult<DocumentRequirementDto[]>
> {
  return bffFetch<DocumentRequirementDto[]>("tenant/students/document-requirements");
}

export async function createAdmission(
  payload: UpsertAdmissionRequest,
  csrfToken: string,
): Promise<ApiResult<AdmissionApplicationDto>> {
  return bffFetch<AdmissionApplicationDto>(base, { method: "POST", body: payload, csrfToken });
}

export async function updateAdmission(
  id: string,
  payload: UpsertAdmissionRequest,
  csrfToken: string,
): Promise<ApiResult<AdmissionApplicationDto>> {
  return bffFetch<AdmissionApplicationDto>(byId(id), { method: "PUT", body: payload, csrfToken });
}

export async function acceptAdmission(
  id: string,
  studentCode: string,
  csrfToken: string,
): Promise<ApiResult<AdmissionApplicationDto>> {
  return bffFetch<AdmissionApplicationDto>(`${byId(id)}/accept`, {
    method: "POST",
    body: { studentCode },
    csrfToken,
  });
}

export async function rejectAdmission(
  id: string,
  reason: string,
  csrfToken: string,
): Promise<ApiResult<AdmissionApplicationDto>> {
  return bffFetch<AdmissionApplicationDto>(`${byId(id)}/reject`, {
    method: "POST",
    body: { reason },
    csrfToken,
  });
}
