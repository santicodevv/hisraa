"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { localizeReinscriptionProblem } from "../../reinscriptions/schemas/reinscription-schemas";
import {
  clearCoursePromotionDecision,
  fetchCoursePromotion,
  saveCoursePromotionDecision,
} from "../api/course-promotion-api";
import {
  buildPromotionRequest,
  filterPromotionRows,
  isAwaitingGrades,
  paginatePromotionRows,
  promotionOptions,
  promotionSummary,
  resolvePromotionRow,
  type CoursePromotionDto,
  type PromotionDraft,
  type PromotionDrafts,
  type PromotionOption,
  type PromotionRowDto,
} from "../schemas/course-promotion-schemas";
import type { ProblemDetails } from "@/lib/api/types";

/** Promoción del curso: sugerencia calculada y decisión final del encargado (0% JSX). */
export function useCoursePromotion(sectionId: string, csrfToken: string) {
  const [data, setData] = useState<CoursePromotionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<PromotionDrafts>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const [rowProblems, setRowProblems] = useState<Record<string, ProblemDetails>>({});
  useSchoolFeedback(feedback);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCoursePromotion(sectionId, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      if (result.ok) {
        setData(result.data);
        setProblem(null);
      } else {
        setProblem(localizeReinscriptionProblem({ ...result.problem, status: result.status }));
      }
    });
    return () => controller.abort();
  }, [sectionId, attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setAttempt((value) => value + 1);
  }, []);

  const options = useMemo(() => (data ? promotionOptions(data.settings) : []), [data]);
  const available = useMemo(() => options.map((option) => option.value), [options]);
  const rows = useMemo(() => data?.rows ?? [], [data]);
  const filtered = useMemo(() => filterPromotionRows(rows, query), [rows, query]);
  const paged = useMemo(() => paginatePromotionRows(filtered, page), [filtered, page]);
  const summary = useMemo(() => promotionSummary(rows), [rows]);
  const canDecide = !!data?.canDecide;

  function setQuery(value: string) {
    setQueryState(value);
    setPage(1);
  }
  const resolve = (row: PromotionRowDto) =>
    resolvePromotionRow(row, drafts[row.enrollmentId], available);
  const updateDraft = (enrollmentId: string, patch: PromotionDraft) => {
    setRowProblems((current) => withoutKey(current, enrollmentId));
    setDrafts((current) => ({
      ...current,
      [enrollmentId]: { ...current[enrollmentId], ...patch },
    }));
  };
  const selectResult = (enrollmentId: string, result: PromotionOption) =>
    updateDraft(enrollmentId, { result });
  const changeNote = (enrollmentId: string, note: string) => updateDraft(enrollmentId, { note });
  const failRow = (enrollmentId: string, result: { problem: ProblemDetails; status: number }) =>
    setRowProblems((current) => ({
      ...current,
      [enrollmentId]: localizeReinscriptionProblem({ ...result.problem, status: result.status }),
    }));

  /** Guarda y recarga el curso para reflejar la decisión confirmada por el servidor. */
  async function mutate(
    row: PromotionRowDto,
    operation: () => ReturnType<typeof clearCoursePromotionDecision>,
    done: string,
  ) {
    setBusyId(row.enrollmentId);
    const result = await operation();
    if (!result.ok) {
      failRow(row.enrollmentId, result);
      setBusyId(null);
      return;
    }
    const refreshed = await fetchCoursePromotion(sectionId);
    if (refreshed.ok) setData(refreshed.data);
    else
      setProblem(localizeReinscriptionProblem({ ...refreshed.problem, status: refreshed.status }));
    setDrafts((current) => withoutKey(current, row.enrollmentId));
    setBusyId(null);
    setFeedback({ tone: "success", title: done });
  }

  const save = (row: PromotionRowDto) => {
    if (!canDecide || busyId || isAwaitingGrades(row)) return;
    const build = buildPromotionRequest(resolve(row));
    if (!build.ok) {
      setRowProblems((current) => ({
        ...current,
        [row.enrollmentId]: { title: "Datos inválidos", detail: build.message, status: 400 },
      }));
      return;
    }
    void mutate(
      row,
      () => saveCoursePromotionDecision(sectionId, row.enrollmentId, build.request, csrfToken),
      `Decisión guardada para ${row.fullName}`,
    );
  };
  const revert = (row: PromotionRowDto) => {
    if (!canDecide || busyId) return;
    void mutate(
      row,
      () => clearCoursePromotionDecision(sectionId, row.enrollmentId, csrfToken),
      `${row.fullName} vuelve a la sugerencia`,
    );
  };

  return {
    data,
    loading,
    problem,
    reload,
    options,
    canDecide,
    query,
    setQuery,
    paged,
    setPage,
    summary,
    resolve,
    selectResult,
    changeNote,
    save,
    revert,
    busyId,
    rowProblems,
  };
}
export type CoursePromotionState = ReturnType<typeof useCoursePromotion>;

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([item]) => item !== key));
}
