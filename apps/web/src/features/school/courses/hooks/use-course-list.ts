"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { filterCourses, groupCoursesByGrade, type CourseListDto } from "../schemas/course-schemas";

export function useCourseList(list: CourseListDto | null) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const courses = useMemo(() => list?.courses ?? [], [list]);
  const filtered = useMemo(() => filterCourses(courses, query), [courses, query]);
  const groups = useMemo(() => groupCoursesByGrade(filtered), [filtered]);
  return {
    query,
    setQuery,
    groups,
    total: courses.length,
    visible: filtered.length,
    refreshing,
    refresh: () => startRefresh(() => router.refresh()),
  };
}
export type CourseListState = ReturnType<typeof useCourseList>;
