import { bffFetch } from "@/lib/api/bff-client";
import type {
  ApiResult,
  ReviewStudentDocumentRequest,
  StudentDocumentChecklistDto,
  StudentDocumentChecklistItemDto,
} from "@/lib/api/types";

export async function fetchStudentDocumentChecklist(
  studentId: string,
  enrollmentId?: string | null,
): Promise<ApiResult<StudentDocumentChecklistDto>> {
  const query = enrollmentId ? `?enrollmentId=${encodeURIComponent(enrollmentId)}` : "";
  return bffFetch<StudentDocumentChecklistDto>(
    `tenant/students/${encodeURIComponent(studentId)}/documents${query}`,
  );
}

export async function uploadStudentDocument(
  studentId: string,
  requirementId: string,
  file: File,
  csrfToken: string,
  options?: { enrollmentId?: string | null; expiresAtDate?: string | null },
): Promise<ApiResult<StudentDocumentChecklistItemDto>> {
  const body = new FormData();
  body.append("file", file, file.name);
  if (options?.enrollmentId) {
    body.append("enrollmentId", options.enrollmentId);
  }
  if (options?.expiresAtDate) {
    body.append("expiresAtDate", options.expiresAtDate);
  }
  return bffFetch<StudentDocumentChecklistItemDto>(
    `tenant/students/${encodeURIComponent(studentId)}/documents/${encodeURIComponent(requirementId)}`,
    {
      method: "PUT",
      body,
      csrfToken,
    },
  );
}

export async function reviewStudentDocument(
  studentId: string,
  requirementId: string,
  payload: ReviewStudentDocumentRequest,
  csrfToken: string,
): Promise<ApiResult<StudentDocumentChecklistItemDto>> {
  return bffFetch<StudentDocumentChecklistItemDto>(
    `tenant/students/${encodeURIComponent(studentId)}/documents/${encodeURIComponent(requirementId)}/review`,
    {
      method: "POST",
      body: payload,
      csrfToken,
    },
  );
}

export function studentDocumentFileUrl(studentId: string, submissionId: string): string {
  return `/api/bff/tenant/students/${encodeURIComponent(studentId)}/documents/submissions/${encodeURIComponent(submissionId)}/file`;
}

export function fetchStudentDocumentFile(
  studentId: string,
  submissionId: string,
  signal?: AbortSignal,
) {
  return bffFetch<Blob>(
    `tenant/students/${encodeURIComponent(studentId)}/documents/submissions/${encodeURIComponent(submissionId)}/file`,
    {
      responseType: "blob",
      signal,
      headers: { Accept: "application/pdf, image/jpeg, image/png, application/problem+json" },
    },
  );
}
