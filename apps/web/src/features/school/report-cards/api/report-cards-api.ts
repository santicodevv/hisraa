import { bffFetch } from "@/lib/api/bff-client";
import type { ReportCardDocumentDto, ReportCardPeriod } from "../schemas/report-card-schemas";

const BASE = "tenant/report-cards";
const period = (periodCode: ReportCardPeriod) => new URLSearchParams({ periodCode });

export const reportCardSectionsPath = (academicYearId: string | null) =>
  `/api/${BASE}/sections${academicYearId ? `?${new URLSearchParams({ academicYearId })}` : ""}`;

export const reportCardSectionPath = (sectionId: string) =>
  `/api/${BASE}/sections/${encodeURIComponent(sectionId)}`;

export const getReportCardDocument = (
  enrollmentId: string,
  periodCode: ReportCardPeriod,
  signal?: AbortSignal,
) =>
  bffFetch<ReportCardDocumentDto>(
    `${BASE}/enrollments/${encodeURIComponent(enrollmentId)}/document?${period(periodCode)}`,
    { signal },
  );

export const saveReportCardObservation = (
  enrollmentId: string,
  periodCode: ReportCardPeriod,
  text: string,
  csrfToken: string,
) =>
  bffFetch<void>(`${BASE}/enrollments/${encodeURIComponent(enrollmentId)}/observation`, {
    method: "PUT",
    body: { periodCode, text: text || null },
    csrfToken,
  });

export const reportCardPdfUrl = (enrollmentId: string, periodCode: ReportCardPeriod) =>
  `/api/bff/${BASE}/enrollments/${encodeURIComponent(enrollmentId)}/period-pdf?${period(periodCode)}`;

export const sectionPdfUrl = (sectionId: string, periodCode: ReportCardPeriod) =>
  `/api/bff/${BASE}/sections/${encodeURIComponent(sectionId)}/pdf?${period(periodCode)}`;
