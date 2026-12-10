"use client";

import type { SetStateAction } from "react";
import { useStudentDirectory } from "../../students/hooks/use-student-directory";
import type { AcademicState } from "./use-academic-workspace";

export function useAcademicAssignmentDirectory(state: AcademicState) {
  const assignments = useStudentDirectory(state.filteredAssignments);
  const teachers = useStudentDirectory(state.teacherGroups);
  const resetPage = () => {
    assignments.setPage(1);
    teachers.setPage(1);
  };

  return {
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
