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

/**
 * Materia y modo (períodos o recuperación) de la pestaña Calificaciones. Vive en el detalle del
 * curso para que la materia se elija desde el encabezado. El período no se elige: el servidor
 * abre el primero que aún no está publicado.
 */
export function useCourseGrading(
  detail: CourseDetailDto | null,
  access: CourseGradingAccess,
  csrfToken: string,
  confirmDiscard: () => boolean,
) {
  const search = useSearchParams();
  const subjects = useMemo(() => detail?.subjects ?? [], [detail?.subjects]);
  const ownSubjects = useMemo(() => ownCourseSubjects(subjects), [subjects]);
  const recoveryOnly =
    ownSubjects.length === 0 && Boolean(detail?.canManageStudents) && subjects.length > 0;
  const availableSubjects = recoveryOnly ? subjects : ownSubjects;
  const [mode, setMode] = useState<CourseGradingMode>(() =>
    recoveryOnly || search.get("mode") === "recovery" ? "recovery" : "periods",
  );
  const [subjectId, setSubjectId] = useState<string | null>(() => {
    const requested = search.get("subject");
    if (recoveryOnly)
      return (
        subjects.find((item) => item.teacherAssignmentId === requested)?.teacherAssignmentId ??
        subjects[0]?.teacherAssignmentId ??
        null
      );
    return resolveGradingSelection(subjects, requested)?.teacherAssignmentId ?? null;
  });
  const selectedSubject =
    availableSubjects.find((item) => item.teacherAssignmentId === subjectId) ?? null;
  const initial =
    access.initial && access.initial.teacherAssignmentId === subjectId ? access.initial : null;
  const data: TeacherGradingData | null = useMemo(
    () =>
      !recoveryOnly && subjectId
        ? {
            assignmentId: subjectId,
            workspace: initial?.workspace ?? null,
            initialProblem: initial?.problem ?? null,
            canRead: access.canRead,
            csrfToken,
          }
        : null,
    [recoveryOnly, subjectId, initial, access.canRead, csrfToken],
  );
  function selectSubject(value: string) {
    if (value === subjectId || !confirmDiscard()) return;
    window.history.replaceState(
      null,
      "",
      courseGradingHref(window.location.pathname, window.location.search, value),
    );
    setSubjectId(value);
  }
  function changeMode(next: CourseGradingMode) {
    if (next === mode || (recoveryOnly && next === "periods") || !confirmDiscard()) return;
    setMode(next);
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
  };
}
export type CourseGradingState = ReturnType<typeof useCourseGrading>;
