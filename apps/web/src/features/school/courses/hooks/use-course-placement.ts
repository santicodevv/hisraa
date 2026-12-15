"use client";
import { useMemo, useState, useTransition } from "react";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { usePanelExitRegistration } from "../../hooks/use-school-panel-motion";
import { savePlacements } from "../../enrollments/api/placements-api";
import {
  PLACEMENT_MAX_ITEMS,
  buildCoursePlacementRequest,
  isStalePlacementProblem,
  localizePlacementProblem,
  placementStudentsLabel,
} from "../../enrollments/schemas/placement-schemas";
import type { ProblemDetails } from "@/lib/api/types";
import {
  courseRemainingSeats,
  filterCandidates,
  pruneSelection,
  toggleAllCandidates,
  toggleCandidate,
  type CourseDetailDto,
} from "../schemas/course-schemas";

export function useCoursePlacement(
  detail: CourseDetailDto | null,
  csrfToken: string,
  refresh: () => void,
) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const exit = usePanelExitRegistration();
  useSchoolFeedback(problem ? { tone: "error", ...problem } : feedback);

  const course = detail?.course ?? null;
  const candidates = useMemo(() => detail?.candidates ?? [], [detail?.candidates]);
  const remaining = course ? courseRemainingSeats(course) : 0;
  const visible = useMemo(() => filterCandidates(candidates, query), [candidates, query]);
  const effective = useMemo(() => pruneSelection(selected, candidates), [selected, candidates]);
  const available = !!detail?.canManageStudents && !!course && !course.isClosed;

  function reset() {
    setQuery("");
    setSelected(new Set());
    setNotice(null);
  }
  function show() {
    if (!available) return;
    setProblem(null);
    setFeedback(null);
    reset();
    setOpen(true);
  }
  function close() {
    if (!pending) setOpen(false);
  }
  function toggle(studentId: string) {
    const result = toggleCandidate(effective, studentId, remaining);
    setSelected(result.selected);
    setNotice(result.blocked ? "No hay más cupos disponibles en este curso." : null);
  }
  function toggleVisible() {
    const result = toggleAllCandidates(
      effective,
      visible.map((item) => item.studentId),
      remaining,
    );
    setSelected(result.selected);
    setNotice(result.blocked ? "Seleccionamos solo los estudiantes que caben en los cupos." : null);
  }
  function submit() {
    if (!available || !course || !effective.size || pending) return;
    if (effective.size > PLACEMENT_MAX_ITEMS) {
      setNotice(`Ubica máximo ${PLACEMENT_MAX_ITEMS} estudiantes por operación.`);
      return;
    }
    setProblem(null);
    const payload = buildCoursePlacementRequest(course.academicYearId, course.sectionId, [
      ...effective,
    ]);
    startTransition(async () => {
      const result = await savePlacements(payload, csrfToken);
      if (result.ok) {
        const count = result.data.placedCount;
        if (!(await exit.waitForExit())) return;
        setOpen(false);
        reset();
        setFeedback({
          tone: "success",
          title: `${placementStudentsLabel(count)} ${count === 1 ? "agregado" : "agregados"}`,
        });
        refresh();
        return;
      }
      setProblem(localizePlacementProblem({ ...result.problem, status: result.status }));
      if (isStalePlacementProblem(result.problem)) refresh();
    });
  }

  return {
    open,
    show,
    close,
    available,
    query,
    setQuery,
    visible,
    selected: effective,
    selectedCount: effective.size,
    remaining,
    notice,
    pending,
    toggle,
    toggleVisible,
    submit,
    registerExit: exit.register,
  };
}
export type CoursePlacementState = ReturnType<typeof useCoursePlacement>;
