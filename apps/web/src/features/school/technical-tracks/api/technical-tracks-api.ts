import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type {
  TechnicalOptionsDto,
  TechnicalTrackDto,
  TechnicalTrackPageDto,
  TechnicalTrackRequest,
} from "../schemas/technical-track-schemas";

const BASE = "tenant/technical-tracks";

export function technicalTracksQuery(query: {
  search: string;
  page: number;
  pageSize: number;
  /** Con año, cada plan trae su ocupación (`enrolledCount`). */
  academicYearId?: string | null;
}) {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  const search = query.search.trim();
  if (search) params.set("search", search);
  if (query.academicYearId) params.set("academicYearId", query.academicYearId);
  return params.toString();
}

export const fetchTechnicalTracks = (
  query: { search: string; page: number; pageSize: number; academicYearId?: string | null },
  signal?: AbortSignal,
): Promise<ApiResult<TechnicalTrackPageDto>> =>
  bffFetch<TechnicalTrackPageDto>(`${BASE}?${technicalTracksQuery(query)}`, { signal });

export const fetchTechnicalOptions = (): Promise<ApiResult<TechnicalOptionsDto>> =>
  bffFetch<TechnicalOptionsDto>(`${BASE}/options`);

export const createTechnicalTrack = (
  payload: TechnicalTrackRequest,
  csrfToken: string,
): Promise<ApiResult<TechnicalTrackDto>> =>
  bffFetch<TechnicalTrackDto>(BASE, { method: "POST", body: payload, csrfToken });

export const updateTechnicalTrack = (
  id: string,
  payload: TechnicalTrackRequest,
  csrfToken: string,
): Promise<ApiResult<TechnicalTrackDto>> =>
  bffFetch<TechnicalTrackDto>(`${BASE}/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: payload,
    csrfToken,
  });

export const saveTechnicalPlan = (
  id: string,
  gradeLevelId: string,
  subjectIds: string[],
  csrfToken: string,
): Promise<ApiResult<TechnicalTrackDto>> =>
  bffFetch<TechnicalTrackDto>(
    `${BASE}/${encodeURIComponent(id)}/grade-levels/${encodeURIComponent(gradeLevelId)}/subjects`,
    { method: "PUT", body: { subjectIds }, csrfToken },
  );
