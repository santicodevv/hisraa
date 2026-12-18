"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import type { ProblemDetails } from "@/lib/api/types";
import {
  fetchCourseSubjectRecoveries,
  saveCourseSubjectRecovery,
} from "../api/course-recovery-api";
import {
  buildCourseRecoveryRequest,
  localizeCourseRecoveryProblem,
  type CourseRecoveryDraft,
  type CourseRecoveryDrafts,
  type CourseRecoveryRowDto,
  type CourseSubjectRecoveryDto,
} from "../schemas/course-recovery-schemas";

export function useCourseRecovery(sectionId: string, subjectId: string, csrfToken: string) {
  const [data, setData] = useState<CourseSubjectRecoveryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [drafts, setDrafts] = useState<CourseRecoveryDrafts>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    title: string;
    detail?: string;
    status?: number;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  useSchoolFeedback(feedback);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCourseSubjectRecoveries(sectionId, subjectId, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      if (result.ok) {
        setData(result.data);
        setProblem(null);
      } else {
        setProblem(localizeCourseRecoveryProblem({ ...result.problem, status: result.status }));
      }
    });
    return () => controller.abort();
  }, [sectionId, subjectId, attempt]);

  const refresh = useCallback(() => {
    setProblem(null);
    setLoading(true);
    setAttempt((count) => count + 1);
  }, []);

  const updateDraft = useCallback((enrollmentId: string, patch: CourseRecoveryDraft) => {
    setDrafts((current) => ({
      ...current,
      [enrollmentId]: { ...current[enrollmentId], ...patch },
    }));
  }, []);

  const saveRow = useCallback(
    (row: CourseRecoveryRowDto) => {
      if (!data?.canManage || !data.yearClosed) return;
      const build = buildCourseRecoveryRequest(row, drafts[row.enrollmentId]);
      if (!build.ok) {
        setFeedback({ tone: "error", title: "Nota inválida", detail: build.message, status: 400 });
        return;
      }
      setSavingId(row.enrollmentId);
      setFeedback(null);
      startTransition(async () => {
        const result = await saveCourseSubjectRecovery(
          sectionId,
          subjectId,
          row.enrollmentId,
          build.request,
          csrfToken,
        );
        setSavingId(null);
        if (!result.ok) {
          const localized = localizeCourseRecoveryProblem({
            ...result.problem,
            status: result.status,
          });
          setFeedback({
            tone: "error",
            title: localized.title,
            detail: localized.detail,
            status: localized.status,
          });
          return;
        }
        setDrafts((current) =>
          Object.fromEntries(Object.entries(current).filter(([id]) => id !== row.enrollmentId)),
        );
        setFeedback({
          tone: "success",
          title: `Recuperación de ${row.studentFullName} guardada`,
        });
        setAttempt((count) => count + 1);
      });
    },
    [data, drafts, sectionId, subjectId, csrfToken],
  );

  return {
    data,
    loading,
    problem,
    drafts,
    savingId,
    busy: loading || isPending,
    refresh,
    updateDraft,
    saveRow,
  };
}

export type CourseRecoveryState = ReturnType<typeof useCourseRecovery>;
