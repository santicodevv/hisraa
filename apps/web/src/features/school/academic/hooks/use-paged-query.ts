"use client";

import { useEffect, useMemo, useState } from "react";
import type { ApiResult } from "@/lib/api/types";

export type PagedQueryStatus = "idle" | "loading" | "ready" | "error";

type PagedData<T> = { items: T[]; total: number };

type Options<T> = {
  enabled: boolean;
  pageSize: number;
  /** Filters; a change in any of them re-runs the request. */
  filter: string | undefined;
  search: string;
  refreshKey: unknown;
  load: (page: number, signal: AbortSignal) => Promise<ApiResult<PagedData<T>>>;
};

type Response<T> = { request: object; ok: boolean; rows: T[]; total: number };

/** Fetches one server page at a time and keeps the last rows while the next page loads. */
export function usePagedQuery<T>({
  enabled,
  pageSize,
  filter,
  search,
  refreshKey,
  load,
}: Options<T>) {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<Response<T> | null>(null);
  // A new identity per request lets us tell a stale response from the current one.
  const request = useMemo(
    () => ({ enabled, page, attempt, filter, search, refreshKey }),
    [enabled, page, attempt, filter, search, refreshKey],
  );

  useEffect(() => {
    if (!request.enabled) return;
    const controller = new AbortController();
    void load(request.page, controller.signal).then((result) => {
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
      const lastPage = Math.max(1, Math.ceil(result.data.total / pageSize));
      if (request.page > lastPage) {
        setPage(lastPage);
        return;
      }
      setResponse({ request, ok: true, rows: result.data.items, total: result.data.total });
    });
    return () => controller.abort();
    // `load` is recreated every render; the request identity already captures its inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, pageSize]);

  const total = response?.total ?? 0;
  const status: PagedQueryStatus = !enabled
    ? "idle"
    : response?.request !== request
      ? "loading"
      : response.ok
        ? "ready"
        : "error";

  return {
    rows: response?.rows ?? [],
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    total,
    status,
    setPage,
    reload: () => setAttempt((value) => value + 1),
  };
}
