import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type { SavePlacementsRequest, SavePlacementsResultDto } from "../schemas/placement-schemas";

export async function savePlacements(
  payload: SavePlacementsRequest,
  csrfToken: string,
): Promise<ApiResult<SavePlacementsResultDto>> {
  return bffFetch<SavePlacementsResultDto>("tenant/placements", {
    method: "POST",
    body: payload,
    csrfToken,
  });
}
