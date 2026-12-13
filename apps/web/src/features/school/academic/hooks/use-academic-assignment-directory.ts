"use client";

import { useEffect, useState, type SetStateAction } from "react";
import {
  useTeacherAssignmentGroups,
  useTeacherAssignmentsPage,
} from "./use-teacher-assignment-groups";
import type { AcademicState } from "./use-academic-workspace";

const SEARCH_DEBOUNCE_MS = 300;

export function useAcademicAssignmentDirectory(state: AcademicState) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const isTeacherView = state.assignmentView === "teacher";
  const filters = {
    academicYearId:
      state.selectedAcademicYearId === "all" ? undefined : state.selectedAcademicYearId,
    search: debouncedQuery,
    refreshKey: state.overview.teacherAssignments,
  };
  const assignments = useTeacherAssignmentsPage({ ...filters, enabled: !isTeacherView });
  const teachers = useTeacherAssignmentGroups({ ...filters, enabled: isTeacherView });
  const current = isTeacherView ? teachers : assignments;
  const resetPage = () => {
    assignments.setPage(1);
    teachers.setPage(1);
  };

  return {
    query,
    hasResults: current.status !== "ready" || current.total > 0,
    setQuery: (value: string) => {
      setQuery(value);
      resetPage();
    },
    assignments,
    teachers,
    pagination: current,
    setAcademicYear: (value: SetStateAction<string>) => {
      state.setSelectedAcademicYearId(value);
      resetPage();
    },
    setView: (value: string) => {
      state.setAssignmentView(value);
      resetPage();
    },
  };
}
