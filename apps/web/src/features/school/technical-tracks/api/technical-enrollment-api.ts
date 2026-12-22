import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type {
  TechnicalAvailabilityDto,
  TechnicalEnrollmentResultDto,
} from "../schemas/technical-enrollment-schemas";

const BASE = "tenant/technical-tracks";

export function availabilityQuery(academicYearId: string, gradeLevelId: string): string {
  return new URLSearchParams({ academicYearId, gradeLevelId }).toString();
}

export const fetchTechnicalAvailability = (
  academicYearId: string,
  gradeLevelId: string,
  signal?: AbortSignal,
): Promise<ApiResult<TechnicalAvailabilityDto[]>> =>
  bffFetch<TechnicalAvailabilityDto[]>(
    `${BASE}/availability?${availabilityQuery(academicYearId, gradeLevelId)}`,
    { signal },
  );

/** `technicalTrackId: null` quita la técnica de la matrícula. */
export const assignTechnicalTrack = (
  enrollmentId: string,
  technicalTrackId: string | null,
  csrfToken: string,
): Promise<ApiResult<TechnicalEnrollmentResultDto>> =>
  bffFetch<TechnicalEnrollmentResultDto>(
    `${BASE}/enrollments/${encodeURIComponent(enrollmentId)}`,
    {
      method: "PUT",
      body: { technicalTrackId },
      csrfToken,
    },
  );
