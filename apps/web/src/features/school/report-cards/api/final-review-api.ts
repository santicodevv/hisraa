import { bffFetch } from "@/lib/api/bff-client";
import type { FinalReviewWorkspaceDto, TutoredSectionDto } from "../schemas/final-review-types";

export const getTutoredSections = (signal?: AbortSignal) =>
  bffFetch<TutoredSectionDto[]>("tenant/report-cards/tutored-sections", { signal });
export const getFinalReview = (sectionId: string, signal?: AbortSignal) =>
  bffFetch<FinalReviewWorkspaceDto>(
    `tenant/report-cards/final-review?${new URLSearchParams({ sectionId })}`,
    { signal },
  );
export const approveFinalReview = (
  sectionId: string,
  sourceFingerprint: string,
  csrfToken: string,
) =>
  bffFetch<{ id: string; sourceFingerprint: string; approvedAtUtc: string }>(
    "tenant/report-cards/final-review/approve",
    { method: "POST", body: { sectionId, sourceFingerprint }, csrfToken },
  );
export const publishFinalReportCards = (
  sectionId: string,
  sourceFingerprint: string,
  correctionReason: string | null,
  csrfToken: string,
) =>
  bffFetch<{ publishedCount: number; snapshotIds: string[] }>("tenant/report-cards/final/publish", {
    method: "POST",
    body: { sectionId, sourceFingerprint, correctionReason },
    csrfToken,
  });

export const snapshotPdfUrl = (snapshotId: string) =>
  `/api/bff/tenant/report-cards/snapshots/${encodeURIComponent(snapshotId)}/pdf`;

export const enrollmentPeriodPdfUrl = (enrollmentId: string, periodCode: string) =>
  `/api/bff/tenant/report-cards/enrollments/${encodeURIComponent(enrollmentId)}/period-pdf?${new URLSearchParams({ periodCode })}`;
