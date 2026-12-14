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

/** Materia seleccionada, sincronizada con ?subject=&period= de la URL. */
export function useCourseGrading(
  detail: CourseDetailDto,
  access: CourseGradingAccess,
  csrfToken: string,
  confirmDiscard: () => boolean,
) {
  const search = useSearchParams();
  const ownSubjects = useMemo(() => ownCourseSubjects(detail.subjects), [detail.subjects]);
  const [selection, setSelection] = useState(() =>
    resolveGradingSelection(detail.subjects, search.get("subject"), search.get("period")),
  );
  const subjectId = selection?.teacherAssignmentId ?? null;
  const initial =
    access.initial &&
    selection &&
    access.initial.teacherAssignmentId === selection.teacherAssignmentId &&
    access.initial.period === selection.period
      ? access.initial
      : null;
  const data: TeacherGradingData | null = useMemo(
    () =>
      selection
        ? {
            assignmentId: selection.teacherAssignmentId,
            period: selection.period,
            workspace: initial?.workspace ?? null,
            initialProblem: initial?.problem ?? null,
            canRead: access.canRead,
            csrfToken,
          }
        : null,
    [selection, initial, access.canRead, csrfToken],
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
  /** Escribe el período elegido en la URL sin recargar el curso. */
  function periodHref(period: string) {
    return courseGradingHref(
      window.location.pathname,
      window.location.search,
      subjectId ?? "",
      period,
    );
  }
  return { ownSubjects, subjectId, data, selectSubject, periodHref };
}
