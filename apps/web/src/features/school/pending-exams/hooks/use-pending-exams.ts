"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ProblemDetails } from "@/lib/api/types";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import {
  fetchPendingExams,
  grantPendingExamRetry,
  recordPendingExamScore,
} from "../api/pending-exams-api";
import {
  PENDING_EXAM_STATUS_META,
  parseExamScore,
  pendingExamKey,
  validateRetryReason,
  type PendingExamItemDto,
  type PendingExamListDto,
  type PendingExamStatusFilter,
} from "../schemas/pending-exam-schemas";

type Feedback = { tone: "success" | "error"; title: string; detail?: string };

/** Sección Exámenes pendientes (0% JSX): filtros y páginas en el servidor, nota por fila y nueva oportunidad. */
export function usePendingExams(initial: PendingExamListDto | null, csrfToken: string) {
  const [list, setList] = useState(initial);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PendingExamStatusFilter>("all");
  const [page, setPage] = useState(initial?.page ?? 1);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [retryItem, setRetryItem] = useState<PendingExamItemDto | null>(null);
  const [retryReason, setRetryReason] = useState("");
  const [retryProblem, setRetryProblem] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, startLoading] = useTransition();
  const firstRender = useRef(true);
  useSchoolFeedback(feedback);

  const yearId = list?.academicYearId ?? initial?.academicYearId ?? null;

  function load(next: { search?: string; status?: PendingExamStatusFilter; page?: number } = {}) {
    const query = {
      academicYearId: yearId,
      search: next.search ?? search,
      status: next.status ?? status,
      page: next.page ?? page,
    };
    startLoading(async () => {
      const result = await fetchPendingExams(query);
      if (result.ok) {
        setList(result.data);
        setProblem(null);
      } else {
        setProblem({ ...result.problem, status: result.status });
      }
    });
  }

  // La búsqueda espera a que se deje de escribir para no pedir una lista por tecla.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const timer = window.setTimeout(() => load({ search, page: 1 }), 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }
  function changeStatus(value: PendingExamStatusFilter) {
    setStatus(value);
    setPage(1);
    load({ status: value, page: 1 });
  }
  function changePage(value: number) {
    setPage(value);
    load({ page: value });
  }
  function setDraft(item: PendingExamItemDto, value: string) {
    setDrafts((current) => ({ ...current, [pendingExamKey(item)]: value }));
  }

  async function saveScore(item: PendingExamItemDto) {
    const key = pendingExamKey(item);
    const parsed = parseExamScore(drafts[key] ?? "");
    if (!parsed.ok || busyKey) return;
    setBusyKey(key);
    const result = await recordPendingExamScore(
      {
        sourceEnrollmentId: item.sourceEnrollmentId,
        subjectId: item.subjectId,
        examScore: parsed.score,
      },
      csrfToken,
    );
    setBusyKey(null);
    if (!result.ok) {
      setFeedback({ tone: "error", title: "No se guardó la nota", detail: result.problem.detail });
      return;
    }
    setDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([item]) => item !== key)),
    );
    setFeedback({
      tone: "success",
      title: `${item.subjectName}: ${PENDING_EXAM_STATUS_META[result.data.status].label.toLowerCase()}`,
      detail: `${item.studentFullName}, intento ${result.data.attempt}`,
    });
    load();
  }

  function openRetry(item: PendingExamItemDto) {
    setRetryItem(item);
    setRetryReason("");
    setRetryProblem(null);
  }
  function closeRetry() {
    if (busyKey) return;
    setRetryItem(null);
  }
  async function confirmRetry() {
    if (!retryItem || busyKey) return;
    const invalid = validateRetryReason(retryReason);
    if (invalid) {
      setRetryProblem(invalid);
      return;
    }
    const key = pendingExamKey(retryItem);
    setBusyKey(key);
    const result = await grantPendingExamRetry(
      {
        sourceEnrollmentId: retryItem.sourceEnrollmentId,
        subjectId: retryItem.subjectId,
        reason: retryReason.trim(),
      },
      csrfToken,
    );
    setBusyKey(null);
    if (!result.ok) {
      setRetryProblem(result.problem.detail ?? result.problem.title);
      return;
    }
    setFeedback({
      tone: "success",
      title: `Nueva oportunidad para ${retryItem.studentFullName}`,
      detail: `${retryItem.subjectName}: intento ${result.data.attempt} abierto`,
    });
    setRetryItem(null);
    load();
  }

  return {
    list,
    search,
    status,
    page,
    problem,
    drafts,
    busyKey,
    loading,
    retryItem,
    retryReason,
    retryProblem,
    changeSearch,
    changeStatus,
    changePage,
    setDraft,
    saveScore,
    openRetry,
    closeRetry,
    setRetryReason,
    confirmRetry,
    refresh: () => load(),
  };
}
export type PendingExamsState = ReturnType<typeof usePendingExams>;
