import { bffFetch } from "@/lib/api/bff-client";
import type { ApiResult } from "@/lib/api/types";
import type { StudentQuickSearchItem } from "../schemas/quick-search-schemas";

export async function searchSchoolStudents(
  query: string,
  limit = 8,
  signal?: AbortSignal,
): Promise<ApiResult<StudentQuickSearchItem[]>> {
  const params = new URLSearchParams();
  const trimmed = query.trim();
  if (trimmed) params.set("q", trimmed);
  params.set("limit", String(limit));

  return bffFetch<StudentQuickSearchItem[]>(`tenant/students/search?${params.toString()}`, {
    signal,
  });
}
