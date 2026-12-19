"use client";

import { useEffect, useState, type SetStateAction } from "react";
import { useTeacherAssignmentGroups } from "./use-teacher-assignment-groups";
import type { AcademicState } from "./use-academic-workspace";

const SEARCH_DEBOUNCE_MS = 300;

/** Vista "Por docente": la vista "Por curso" tiene su propio tablero. */
export function useAcademicAssignmentDirectory(state: AcademicState) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const teachers = useTeacherAssignmentGroups({
    academicYearId:
      state.selectedAcademicYearId === "all" ? undefined : state.selectedAcademicYearId,
    search: debouncedQuery,
    refreshKey: state.overview.teacherAssignments,
    enabled: state.assignmentView === "teacher",
  });

  return {
    query,
    hasResults: teachers.status !== "ready" || teachers.total > 0,
    setQuery: (value: string) => {
      setQuery(value);
      teachers.setPage(1);
    },
    teachers,
    setAcademicYear: (value: SetStateAction<string>) => {
      state.setSelectedAcademicYearId(value);
      teachers.setPage(1);
    },
    setView: (value: string) => {
      state.setAssignmentView(value);
      teachers.setPage(1);
    },
  };
}
