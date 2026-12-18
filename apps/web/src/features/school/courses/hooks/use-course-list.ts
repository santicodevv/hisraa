"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  filterCourses,
  groupCoursesByGrade,
  summarizeCourseList,
  type CourseListDto,
  type CourseListFilter,
} from "../schemas/course-schemas";

export function useCourseList(list: CourseListDto | null) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CourseListFilter>("all");
  const [refreshing, startRefresh] = useTransition();
  const courses = useMemo(() => list?.courses ?? [], [list]);
  const counts = useMemo(() => summarizeCourseList(courses), [courses]);
  const filtered = useMemo(() => filterCourses(courses, query, filter), [courses, query, filter]);
  const groups = useMemo(() => groupCoursesByGrade(filtered), [filtered]);
  const hasActiveFilters = query.trim().length > 0 || filter !== "all";
  return {
    query,
    setQuery,
    filter,
    setFilter,
    counts,
    groups,
    total: courses.length,
    visible: filtered.length,
    hasActiveFilters,
    clearFilters: () => {
      setQuery("");
      setFilter("all");
    },
    refreshing,
    refresh: () => startRefresh(() => router.refresh()),
  };
}
export type CourseListState = ReturnType<typeof useCourseList>;
