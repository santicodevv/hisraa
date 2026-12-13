"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  filterRoster,
  paginateRoster,
  parseCourseTab,
  type CourseDetailDto,
  type CourseTab,
} from "../schemas/course-schemas";

export function useCourseDetail(detail: CourseDetailDto | null) {
  const router = useRouter();
  const search = useSearchParams();
  const [tab, setTab] = useState<CourseTab>(() => parseCourseTab(search.get("tab")));
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(1);
  const [refreshing, startRefresh] = useTransition();
  const students = useMemo(
    () => filterRoster(detail?.students ?? [], query),
    [detail?.students, query],
  );
  const roster = useMemo(() => paginateRoster(students, page), [students, page]);
  function setQuery(value: string) {
    setQueryState(value);
    setPage(1);
  }
  function changeTab(value: string) {
    const next = parseCourseTab(value);
    setTab(next);
    const params = new URLSearchParams(window.location.search);
    if (next === "students") params.delete("tab");
    else params.set("tab", next);
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (params.size ? `?${params}` : ""),
    );
  }
  return {
    tab,
    changeTab,
    query,
    setQuery,
    students,
    roster,
    setPage,
    refreshing,
    refresh: () => startRefresh(() => router.refresh()),
  };
}
export type CourseDetailState = ReturnType<typeof useCourseDetail>;
