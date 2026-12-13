"use client";

import { useState, type SetStateAction } from "react";
import { filterTeacherAssignments, groupTeacherAssignments } from "../schemas/academic-view";
import { useStudentDirectory } from "../../students/hooks/use-student-directory";
import type { AcademicState } from "./use-academic-workspace";

export function useAcademicAssignmentDirectory(state: AcademicState) {
  const [query, setQuery] = useState("");
  const filtered = filterTeacherAssignments(state.filteredAssignments, query);
  const assignments = useStudentDirectory(filtered);
  const teachers = useStudentDirectory(groupTeacherAssignments(filtered));
  const resetPage = () => {
    assignments.setPage(1);
    teachers.setPage(1);
  };

  return {
    query,
    hasResults: filtered.length > 0,
    setQuery: (value: string) => {
      setQuery(value);
      resetPage();
    },
    assignments,
    teachers,
    pagination: state.assignmentView === "teacher" ? teachers : assignments,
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
