"use client";

import { useEffect, useMemo, useState } from "react";
import type { TeacherAssignmentGroupDto } from "@/lib/api/types";
import { fetchTeacherAssignmentGroups } from "../api/academic-api";

export const TEACHER_GROUP_PAGE_SIZE = 5;

export type TeacherGroupsStatus = "idle" | "loading" | "ready" | "error";

type Options = {
  enabled: boolean;
  academicYearId?: string;
  search: string;
  refreshKey: unknown;
};

type Response = {
  request: object;
  ok: boolean;
  rows: TeacherAssignmentGroupDto[];
  total: number;
};

/** Loads the "by teacher" view one page of teachers at a time from the API. */
export function useTeacherAssignmentGroups({
  enabled,
  academicYearId,
  search,
  refreshKey,
}: Options) {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<Response | null>(null);
  // A new identity per request lets us tell a stale response from the current one.
  const request = useMemo(
    () => ({ enabled, academicYearId, search, page, refreshKey, attempt }),
    [enabled, academicYearId, search, page, refreshKey, attempt],
  );

  useEffect(() => {
    if (!request.enabled) return;
    const controller = new AbortController();
    void fetchTeacherAssignmentGroups(
      {
        academicYearId: request.academicYearId,
        search: request.search,
        page: request.page,
        pageSize: TEACHER_GROUP_PAGE_SIZE,
      },
      controller.signal,
    ).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok) {
        setResponse((previous) => ({
          request,
          ok: false,
          rows: previous?.rows ?? [],
          total: previous?.total ?? 0,
        }));
        return;
      }
      const lastPage = Math.max(1, Math.ceil(result.data.total / TEACHER_GROUP_PAGE_SIZE));
      if (request.page > lastPage) {
        setPage(lastPage);
        return;
      }
      setResponse({ request, ok: true, rows: result.data.items, total: result.data.total });
    });
    return () => controller.abort();
  }, [request]);

  const total = response?.total ?? 0;
  const status: TeacherGroupsStatus = !enabled
    ? "idle"
    : response?.request !== request
      ? "loading"
      : response.ok
        ? "ready"
        : "error";

  return {
    rows: response?.rows ?? [],
    page,
    pages: Math.max(1, Math.ceil(total / TEACHER_GROUP_PAGE_SIZE)),
    total,
    status,
    setPage,
    reload: () => setAttempt((value) => value + 1),
  };
}
