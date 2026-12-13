"use client";

import { fetchTeacherAssignmentGroups, fetchTeacherAssignmentsPage } from "../api/academic-api";
import { usePagedQuery } from "./use-paged-query";

export const TEACHER_GROUP_PAGE_SIZE = 5;
export const ASSIGNMENT_PAGE_SIZE = 10;

type Options = {
  enabled: boolean;
  academicYearId?: string;
  search: string;
  refreshKey: unknown;
};

/** Loads the "by teacher" view one page of teachers at a time from the API. */
export function useTeacherAssignmentGroups({
  enabled,
  academicYearId,
  search,
  refreshKey,
}: Options) {
  return usePagedQuery({
    enabled,
    pageSize: TEACHER_GROUP_PAGE_SIZE,
    filter: academicYearId,
    search,
    refreshKey,
    load: (page, signal) =>
      fetchTeacherAssignmentGroups(
        { academicYearId, search, page, pageSize: TEACHER_GROUP_PAGE_SIZE },
        signal,
      ),
  });
}

/** Loads the "by section" view one page of assignments at a time from the API. */
export function useTeacherAssignmentsPage({
  enabled,
  academicYearId,
  search,
  refreshKey,
}: Options) {
  return usePagedQuery({
    enabled,
    pageSize: ASSIGNMENT_PAGE_SIZE,
    filter: academicYearId,
    search,
    refreshKey,
    load: (page, signal) =>
      fetchTeacherAssignmentsPage(
        { academicYearId, search, page, pageSize: ASSIGNMENT_PAGE_SIZE },
        signal,
      ),
  });
}
