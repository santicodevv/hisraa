"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import type { ProblemDetails } from "@/lib/api/types";
import { fetchPlacementOverview, savePlacements } from "../api/placements-api";
import {
  PLACEMENT_MAX_ITEMS,
  assignPlacement,
  buildSavePlacementsRequest,
  clearGradeDrafts,
  countDrafts,
  distributePlacement,
  groupPlacementByGrade,
  groupSectionsByGrade,
  isStalePlacementProblem,
  localizePlacementProblem,
  placementStudentsLabel,
  pruneDrafts,
  type PlacementDrafts,
  type PlacementGradeGroup,
  type PlacementOverviewDto,
} from "../schemas/placement-schemas";

export interface UsePlacementsParams {
  initial: PlacementOverviewDto | null;
  yearId: string;
  csrfToken: string;
  canManage: boolean;
  /** Se ejecuta tras guardar para refrescar las vistas que dependen de las matrículas. */
  onSaved: () => void;
}

function toProblem(result: { problem: ProblemDetails; status: number }): ProblemDetails {
  return localizePlacementProblem({ ...result.problem, status: result.status });
}

export function usePlacements({
  initial,
  yearId,
  csrfToken,
  canManage,
  onSaved,
}: UsePlacementsParams) {
  const [overview, setOverview] = useState<PlacementOverviewDto | null>(
    initial && initial.academicYearId === yearId ? initial : null,
  );
  const [drafts, setDrafts] = useState<PlacementDrafts>({});
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [blockMessage, setBlockMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  useSchoolFeedback(feedback);

  const groups = useMemo<PlacementGradeGroup[]>(
    () => (overview ? groupPlacementByGrade(overview) : []),
    [overview],
  );
  const gradeCapacity = useMemo(
    () => (overview ? groupSectionsByGrade(overview.sections) : []),
    [overview],
  );
  const counts = useMemo(() => countDrafts(drafts), [drafts]);
  const draftCount = Object.keys(drafts).length;
  const canPlace = canManage && overview !== null && !overview.isClosed;

  function loadYear(id: string) {
    if (!id) return;
    startTransition(async () => {
      const result = await fetchPlacementOverview(id);
      if (result.ok) {
        setOverview(result.data);
        setProblem(null);
      } else {
        setOverview(null);
        setProblem(toProblem(result));
      }
    });
  }
  function changeYear(id: string) {
    setOverview(null);
    setDrafts({});
    setSelected(new Set());
    setCollapsed(new Set());
    setBlockMessage(null);
    setProblem(null);
    loadYear(id);
  }
  function refresh() {
    loadYear(yearId);
  }

  useEffect(() => {
    // La URL puede pedir un año distinto al que cargó el servidor.
    if (yearId && !overview && initial?.academicYearId !== yearId) loadYear(yearId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function assign(studentId: string, sectionId: string) {
    if (!canPlace || !overview) return;
    const result = assignPlacement(drafts, overview, studentId, sectionId);
    setBlockMessage(result.error);
    setDrafts(result.drafts);
  }
  function toggleSelected(studentId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(studentId)) next.add(studentId);
      return next;
    });
  }
  function toggleGradeSelection(group: PlacementGradeGroup) {
    setSelected((current) => {
      const next = new Set(current);
      const all = group.candidates.every((item) => next.has(item.studentId));
      group.candidates.forEach((item) =>
        all ? next.delete(item.studentId) : next.add(item.studentId),
      );
      return next;
    });
  }
  function distributeGrade(group: PlacementGradeGroup) {
    if (!canPlace || !overview) return;
    const chosen = group.candidates.filter((item) => selected.has(item.studentId));
    const targets = (
      chosen.length ? chosen : group.candidates.filter((item) => !drafts[item.studentId])
    ).map((item) => item.studentId);
    const result = distributePlacement(drafts, overview, group.gradeLevelId, targets);
    setDrafts(result.drafts);
    setBlockMessage(
      result.unassigned
        ? `No hay cupos suficientes en ${group.gradeLevelName} para ${placementStudentsLabel(result.unassigned)}.`
        : null,
    );
  }
  function clearGrade(group: PlacementGradeGroup) {
    if (!overview) return;
    setDrafts((current) => clearGradeDrafts(current, overview, group.gradeLevelId));
    setSelected((current) => {
      const next = new Set(current);
      group.candidates.forEach((item) => next.delete(item.studentId));
      return next;
    });
    setBlockMessage(null);
  }
  function toggleCollapsed(gradeLevelId: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(gradeLevelId)) next.add(gradeLevelId);
      return next;
    });
  }
  function discardDrafts() {
    setDrafts({});
    setBlockMessage(null);
  }

  function save() {
    if (!canPlace || !overview || !draftCount || isPending) return;
    if (draftCount > PLACEMENT_MAX_ITEMS) {
      setBlockMessage(`Ubica máximo ${PLACEMENT_MAX_ITEMS} estudiantes por operación.`);
      return;
    }
    setBlockMessage(null);
    const payload = buildSavePlacementsRequest(overview, drafts);
    startTransition(async () => {
      const result = await savePlacements(payload, csrfToken);
      if (result.ok) {
        setOverview(result.data.overview);
        setDrafts({});
        setSelected(new Set());
        setProblem(null);
        setFeedback({
          tone: "success",
          title: `${placementStudentsLabel(result.data.placedCount)} ${result.data.placedCount === 1 ? "ubicado" : "ubicados"}`,
        });
        onSaved();
        return;
      }
      setProblem(toProblem(result));
      if (isStalePlacementProblem(result.problem)) {
        const fresh = await fetchPlacementOverview(overview.academicYearId);
        if (fresh.ok) {
          setOverview(fresh.data);
          setDrafts((current) => pruneDrafts(current, fresh.data));
        }
      }
    });
  }

  return {
    overview,
    groups,
    gradeCapacity,
    counts,
    drafts,
    draftCount,
    selected,
    collapsed,
    problem,
    blockMessage,
    isPending,
    canPlace,
    changeYear,
    refresh,
    assign,
    toggleSelected,
    toggleGradeSelection,
    distributeGrade,
    clearGrade,
    toggleCollapsed,
    discardDrafts,
    save,
  };
}
export type PlacementsState = ReturnType<typeof usePlacements>;
