import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type {
  PlacementOverviewDto,
  SavePlacementsRequest,
  SavePlacementsResultDto,
} from "../schemas/placement-schemas";

const base = "tenant/placements";

export async function fetchPlacementOverview(
  academicYearId: string,
): Promise<ApiResult<PlacementOverviewDto>> {
  const query = new URLSearchParams({ academicYearId });
  return bffFetch<PlacementOverviewDto>(`${base}?${query.toString()}`);
}

export async function savePlacements(
  payload: SavePlacementsRequest,
  csrfToken: string,
): Promise<ApiResult<SavePlacementsResultDto>> {
  return bffFetch<SavePlacementsResultDto>(base, { method: "POST", body: payload, csrfToken });
}
