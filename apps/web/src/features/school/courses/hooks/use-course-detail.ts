"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  filterRoster,
  parseCourseTab,
  type CourseDetailDto,
  type CourseTab,
} from "../schemas/course-schemas";

export function useCourseDetail(detail: CourseDetailDto | null) {
  const router = useRouter();
  const search = useSearchParams();
  const [tab, setTab] = useState<CourseTab>(() => parseCourseTab(search.get("tab")));
  const [query, setQuery] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const students = useMemo(
    () => filterRoster(detail?.students ?? [], query),
    [detail?.students, query],
  );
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
    refreshing,
    refresh: () => startRefresh(() => router.refresh()),
  };
}
export type CourseDetailState = ReturnType<typeof useCourseDetail>;
