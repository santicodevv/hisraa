"use client";

import { useEffect, useState, type SetStateAction } from "react";
import { filterTeacherAssignments } from "../schemas/academic-view";
import { useStudentDirectory } from "../../students/hooks/use-student-directory";
import { useTeacherAssignmentGroups } from "./use-teacher-assignment-groups";
import type { AcademicState } from "./use-academic-workspace";

const SEARCH_DEBOUNCE_MS = 300;

export function useAcademicAssignmentDirectory(state: AcademicState) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const filtered = filterTeacherAssignments(state.filteredAssignments, query);
  const assignments = useStudentDirectory(filtered);
  const isTeacherView = state.assignmentView === "teacher";
  const teachers = useTeacherAssignmentGroups({
    enabled: isTeacherView,
    academicYearId:
      state.selectedAcademicYearId === "all" ? undefined : state.selectedAcademicYearId,
    search: debouncedQuery,
    refreshKey: state.overview.teacherAssignments,
  });
  const resetPage = () => {
    assignments.setPage(1);
    teachers.setPage(1);
  };

  return {
    query,
    hasResults: isTeacherView
      ? teachers.status !== "ready" || teachers.total > 0
      : filtered.length > 0,
    setQuery: (value: string) => {
      setQuery(value);
      resetPage();
    },
    assignments,
    teachers,
    pagination: isTeacherView ? teachers : assignments,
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
