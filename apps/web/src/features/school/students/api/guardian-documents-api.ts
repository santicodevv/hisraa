import { bffFetch } from "@/lib/api/bff-client";
import type { GuardianIdentityDocumentDto } from "../schemas/guardian-documents";

function documentPath(guardianId: string) {
  return `tenant/students/guardians/${encodeURIComponent(guardianId)}/identity-document`;
}

export function fetchGuardianIdentityDocument(guardianId: string, signal?: AbortSignal) {
  return bffFetch<GuardianIdentityDocumentDto>(documentPath(guardianId), { signal });
}

export function saveGuardianIdentityDocument(
  guardianId: string,
  body: FormData,
  csrfToken: string,
) {
  return bffFetch<GuardianIdentityDocumentDto>(documentPath(guardianId), {
    method: "PUT",
    body,
    csrfToken,
  });
}

export function verifyGuardianIdentityDocument(
  guardianId: string,
  expectedVersion: string,
  csrfToken: string,
) {
  return bffFetch<GuardianIdentityDocumentDto>(`${documentPath(guardianId)}/verify`, {
    method: "POST",
    body: { expectedVersion },
    csrfToken,
  });
}

export function fetchGuardianIdentityFile(
  guardianId: string,
  fileId: string,
  signal?: AbortSignal,
) {
  return bffFetch<Blob>(`${documentPath(guardianId)}/files/${encodeURIComponent(fileId)}`, {
    responseType: "blob",
    signal,
    headers: { Accept: "application/pdf, image/jpeg, image/png, application/problem+json" },
  });
}
