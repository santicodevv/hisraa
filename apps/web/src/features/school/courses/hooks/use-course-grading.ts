"use client";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { TeacherGradingData } from "../../grading/hooks/use-teacher-grading";
import {
  courseGradingHref,
  ownCourseSubjects,
  resolveGradingSelection,
  type CourseDetailDto,
  type CourseGradingAccess,
} from "../schemas/course-schemas";

export type CourseGradingMode = "periods" | "recovery";

/** Materia seleccionada, modo (períodos o recuperación) y sincronización con la URL. */
export function useCourseGrading(
  detail: CourseDetailDto,
  access: CourseGradingAccess,
  csrfToken: string,
  confirmDiscard: () => boolean,
) {
  const search = useSearchParams();
  const ownSubjects = useMemo(() => ownCourseSubjects(detail.subjects), [detail.subjects]);
  const recoveryOnly =
    ownSubjects.length === 0 && detail.canManageStudents && detail.subjects.length > 0;
  const availableSubjects = recoveryOnly ? detail.subjects : ownSubjects;
  const [mode, setMode] = useState<CourseGradingMode>(() =>
    recoveryOnly || search.get("mode") === "recovery" ? "recovery" : "periods",
  );
  const [selection, setSelection] = useState(() => {
    const resolved = resolveGradingSelection(
      detail.subjects,
      search.get("subject"),
      search.get("period"),
    );
    if (resolved) return resolved;
    if (recoveryOnly) {
      const requested = search.get("subject");
      const subject =
        detail.subjects.find((item) => item.teacherAssignmentId === requested) ??
        detail.subjects[0];
      return subject
        ? { teacherAssignmentId: subject.teacherAssignmentId, period: "P1" as const }
        : null;
    }
    return null;
  });
  const subjectId = selection?.teacherAssignmentId ?? null;
  const selectedSubject =
    availableSubjects.find((item) => item.teacherAssignmentId === subjectId) ?? null;
  const initial =
    access.initial &&
    selection &&
    access.initial.teacherAssignmentId === selection.teacherAssignmentId &&
    access.initial.period === selection.period
      ? access.initial
      : null;
  const data: TeacherGradingData | null = useMemo(
    () =>
      !recoveryOnly && selection
        ? {
            assignmentId: selection.teacherAssignmentId,
            period: selection.period,
            workspace: initial?.workspace ?? null,
            initialProblem: initial?.problem ?? null,
            canRead: access.canRead,
            csrfToken,
          }
        : null,
    [recoveryOnly, selection, initial, access.canRead, csrfToken],
  );
  function selectSubject(value: string) {
    if (value === subjectId || !confirmDiscard()) return;
    window.history.replaceState(
      null,
      "",
      courseGradingHref(window.location.pathname, window.location.search, value, "P1"),
    );
    setSelection({ teacherAssignmentId: value, period: "P1" });
  }
  function changeMode(next: CourseGradingMode) {
    if (next === mode || (recoveryOnly && next === "periods") || !confirmDiscard()) return;
    setMode(next);
  }
  /** Escribe el período elegido en la URL sin recargar el curso. */
  function periodHref(period: string) {
    return courseGradingHref(
      window.location.pathname,
      window.location.search,
      subjectId ?? "",
      period,
    );
  }
  return {
    ownSubjects,
    availableSubjects,
    selectedSubject,
    subjectId,
    mode,
    recoveryOnly,
    data,
    selectSubject,
    changeMode,
    periodHref,
  };
}
