"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { localizeReinscriptionProblem } from "../../reinscriptions/schemas/reinscription-schemas";
import {
  clearCoursePromotionDecision,
  fetchCoursePromotion,
  saveCoursePromotionDecision,
} from "../api/course-promotion-api";
import {
  buildPromotionRequest,
  filterPromotionList,
  isAwaitingGrades,
  paginatePromotionRows,
  promotionCounts,
  promotionOptions,
  resolvePromotionRow,
  type CoursePromotionDto,
  type PromotionDrafts,
  type PromotionFilter,
  type PromotionOption,
  type PromotionRowDto,
  type SavePromotionDecisionRequest,
} from "../schemas/course-promotion-schemas";
import type { ApiResult, ProblemDetails } from "@/lib/api/types";

const SAVED_FLASH_MS = 1800;

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([item]) => item !== key));
}

/** Promoción del curso: el tutor decide el resultado de cada estudiante (0% JSX). */
export function useCoursePromotion(sectionId: string, csrfToken: string) {
  const [data, setData] = useState<CoursePromotionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQueryState] = useState("");
  const [filter, setFilterState] = useState<PromotionFilter>("all");
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<PromotionDrafts>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [rowProblems, setRowProblems] = useState<Record<string, ProblemDetails>>({});
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const reload = useCallback(() => {
    setLoading(true);
    setAttempt((value) => value + 1);
  }, []);

  const options = useMemo(() => (data ? promotionOptions(data.settings) : []), [data]);
  const available = useMemo(() => options.map((option) => option.value), [options]);
  const rows = useMemo(() => data?.rows ?? [], [data]);
  const filtered = useMemo(() => filterPromotionList(rows, query, filter), [rows, query, filter]);
  const paged = useMemo(() => paginatePromotionRows(filtered, page), [filtered, page]);
  const counts = useMemo(() => promotionCounts(rows), [rows]);
  const canDecide = !!data?.canDecide;
  const locked = busyId !== null;

  function setQuery(value: string) {
    setQueryState(value);
    setPage(1);
  }
  function setFilter(value: PromotionFilter) {
    setFilterState(value);
    setPage(1);
  }
  const resolve = (row: PromotionRowDto) =>
    resolvePromotionRow(row, drafts[row.enrollmentId], available);

  const clearRowProblem = (enrollmentId: string) =>
    setRowProblems((current) => withoutKey(current, enrollmentId));
  const failRow = (enrollmentId: string, result: { problem: ProblemDetails; status: number }) =>
    setRowProblems((current) => ({
      ...current,
      [enrollmentId]: localizeReinscriptionProblem({ ...result.problem, status: result.status }),
    }));

  async function refresh() {
    const refreshed = await fetchCoursePromotion(sectionId);
    if (refreshed.ok) setData(refreshed.data);
    else
      setProblem(localizeReinscriptionProblem({ ...refreshed.problem, status: refreshed.status }));
  }
  function flashSaved(enrollmentId: string) {
    setSavedId(enrollmentId);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setSavedId(null), SAVED_FLASH_MS);
  }

  /** Autoguardado de una fila: la selección se mueve de inmediato y se revierte si falla. */
  async function persist(row: PromotionRowDto, request: SavePromotionDecisionRequest) {
    const id = row.enrollmentId;
    clearRowProblem(id);
    setDrafts((current) => ({ ...current, [id]: { result: request.result } }));
    setBusyId(id);
    const result = await saveCoursePromotionDecision(sectionId, id, request, csrfToken);
    if (!result.ok) {
      failRow(id, result);
      setDrafts((current) => withoutKey(current, id));
      setBusyId(null);
      return;
    }
    await refresh();
    setDrafts((current) => withoutKey(current, id));
    setBusyId(null);
    flashSaved(id);
  }

  const choose = (row: PromotionRowDto, result: PromotionOption) => {
    if (!canDecide || locked || row.autoRepeats || isAwaitingGrades(row)) return;
    const build = buildPromotionRequest({ result, note: "", dirty: true });
    if (build.ok) void persist(row, build.request);
  };
  const revert = async (row: PromotionRowDto) => {
    if (!canDecide || locked) return;
    setBusyId(row.enrollmentId);
    const result: ApiResult<void> = await clearCoursePromotionDecision(
      sectionId,
      row.enrollmentId,
      csrfToken,
    );
    if (!result.ok) failRow(row.enrollmentId, result);
    else {
      await refresh();
      setDrafts((current) => withoutKey(current, row.enrollmentId));
    }
    setBusyId(null);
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
    filter,
    setFilter,
    paged,
    setPage,
    counts,
    resolve,
    choose,
    revert,
    busyId,
    locked,
    savedId,
    rowProblems,
  };
}
export type CoursePromotionState = ReturnType<typeof useCoursePromotion>;
