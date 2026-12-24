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
import { filterTechnicalClasses } from "../schemas/technical-class";

export function useCourseList(list: CourseListDto | null) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CourseListFilter>("all");
  const [refreshing, startRefresh] = useTransition();
  const courses = useMemo(() => list?.courses ?? [], [list]);
  const counts = useMemo(() => summarizeCourseList(courses), [courses]);
  const filtered = useMemo(() => filterCourses(courses, query, filter), [courses, query, filter]);
  const groups = useMemo(() => groupCoursesByGrade(filtered), [filtered]);
  const technicalTotal = list?.technicalClasses?.length ?? 0;
  // Las clases técnicas no tienen cupo propio: solo se muestran con el filtro «Todos».
  const technicalClasses = useMemo(
    () => (filter === "all" ? filterTechnicalClasses(list?.technicalClasses ?? [], query) : []),
    [list, query, filter],
  );
  const hasActiveFilters = query.trim().length > 0 || filter !== "all";
  return {
    query,
    setQuery,
    filter,
    setFilter,
    counts,
    groups,
    technicalClasses,
    technicalTotal,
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
