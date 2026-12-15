"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { localizeReinscriptionProblem } from "../../reinscriptions/schemas/reinscription-schemas";
import {
  clearCoursePromotionDecision,
  fetchCoursePromotion,
  saveCoursePromotionDecision,
} from "../api/course-promotion-api";
import {
  acceptableRows,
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

/** Promoción del curso: sugerencia calculada y decisión final del tutor (0% JSX). */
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
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const [rowProblems, setRowProblems] = useState<Record<string, ProblemDetails>>({});
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const acceptable = useMemo(() => acceptableRows(rows, available), [rows, available]);
  const canDecide = !!data?.canDecide;
  const locked = busyId !== null || bulk !== null;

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
  const changeNote = (enrollmentId: string, note: string) => {
    clearRowProblem(enrollmentId);
    setDrafts((current) => ({ ...current, [enrollmentId]: { ...current[enrollmentId], note } }));
  };
  const toggleNote = (enrollmentId: string) =>
    setOpenNotes((current) => ({ ...current, [enrollmentId]: !current[enrollmentId] }));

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
  async function persist(
    row: PromotionRowDto,
    request: SavePromotionDecisionRequest,
    closeNote = false,
  ) {
    const id = row.enrollmentId;
    clearRowProblem(id);
    setDrafts((current) => ({ ...current, [id]: { ...current[id], result: request.result } }));
    setBusyId(id);
    const result = await saveCoursePromotionDecision(sectionId, id, request, csrfToken);
    if (!result.ok) {
      failRow(id, result);
      setDrafts((current) => {
        const { result: _discarded, ...rest } = current[id] ?? {};
        void _discarded;
        return { ...current, [id]: rest };
      });
      setBusyId(null);
      return;
    }
    await refresh();
    setDrafts((current) => withoutKey(current, id));
    if (closeNote) setOpenNotes((current) => ({ ...current, [id]: false }));
    setBusyId(null);
    flashSaved(id);
  }

  const choose = (row: PromotionRowDto, result: PromotionOption) => {
    if (!canDecide || locked || isAwaitingGrades(row)) return;
    const build = buildPromotionRequest({ result, note: resolve(row).note, dirty: true });
    if (build.ok) void persist(row, build.request);
  };
  const acceptSuggestion = (row: PromotionRowDto) => {
    if (isAwaitingGrades(row)) return;
    const suggested = row.suggestedResult;
    if (available.includes(suggested as PromotionOption)) choose(row, suggested as PromotionOption);
  };
  const saveNote = (row: PromotionRowDto) => {
    if (!canDecide || locked || isAwaitingGrades(row)) return;
    const build = buildPromotionRequest(resolve(row));
    if (!build.ok) {
      setRowProblems((current) => ({
        ...current,
        [row.enrollmentId]: { title: "Datos inválidos", detail: build.message, status: 400 },
      }));
      return;
    }
    void persist(row, build.request, true);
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

  /** Guarda la sugerencia de cada fila pendiente, una por una, y recarga al final. */
  const acceptAll = async () => {
    if (!canDecide || locked || acceptable.length === 0) return;
    const targets = acceptable;
    setBulk({ done: 0, total: targets.length });
    let done = 0;
    for (const row of targets) {
      const result = await saveCoursePromotionDecision(
        sectionId,
        row.enrollmentId,
        { result: row.suggestedResult as PromotionOption, note: "" },
        csrfToken,
      );
      if (!result.ok) {
        failRow(row.enrollmentId, result);
        break;
      }
      done += 1;
      setBulk({ done, total: targets.length });
    }
    await refresh();
    setBulk(null);
    if (done > 0)
      setFeedback({
        tone: "success",
        title: `${done} ${done === 1 ? "sugerencia aceptada" : "sugerencias aceptadas"}`,
      });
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
    acceptableCount: acceptable.length,
    bulk,
    acceptAll,
    resolve,
    choose,
    acceptSuggestion,
    changeNote,
    saveNote,
    toggleNote,
    openNotes,
    revert,
    busyId,
    locked,
    savedId,
    rowProblems,
  };
}
export type CoursePromotionState = ReturnType<typeof useCoursePromotion>;
