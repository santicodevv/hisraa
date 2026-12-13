"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import {
  fetchStudentDocumentChecklist,
  reviewStudentDocument,
  studentDocumentFileUrl,
  uploadStudentDocument,
} from "../api/student-documents-api";
import { validateStudentDocumentFile } from "../schemas/students-schemas";
import { useStudentDocumentPreview } from "./use-student-document-preview";
import type {
  ProblemDetails,
  StudentDocumentChecklistDto,
  StudentDocumentChecklistItemDto,
  StudentDocumentReviewDecision,
} from "@/lib/api/types";

interface UseStudentDocumentsParams {
  studentId: string | null;
  enrollmentId?: string | null;
  csrfToken: string;
  canRead: boolean;
  canManage: boolean;
}

export function useStudentDocuments({
  studentId,
  enrollmentId = null,
  csrfToken,
  canRead,
  canManage,
}: UseStudentDocumentsParams) {
  const [checklist, setChecklist] = useState<StudentDocumentChecklistDto | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [busyRequirementId, setBusyRequirementId] = useState<string | null>(null);
  const [reviewingItem, setReviewingItem] = useState<{
    item: StudentDocumentChecklistItemDto;
    decision: Extract<StudentDocumentReviewDecision, "Reject" | "Waive">;
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewNotesError, setReviewNotesError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    title: string;
    detail?: string;
    status?: number;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  useSchoolFeedback(feedback);

  const currentKey = studentId && canRead ? `${studentId}:${enrollmentId ?? ""}` : null;
  const loading = Boolean(currentKey && loadedKey !== currentKey);

  const load = useCallback(async () => {
    if (!studentId || !canRead) return;
    const key = `${studentId}:${enrollmentId ?? ""}`;
    const result = await fetchStudentDocumentChecklist(studentId, enrollmentId);
    setLoadedKey(key);
    if (result.ok) {
      setChecklist(result.data);
      setProblem(null);
    } else {
      setProblem({ ...result.problem, status: result.status });
    }
  }, [studentId, enrollmentId, canRead]);

  useEffect(() => {
    if (!studentId || !canRead) return;
    const key = `${studentId}:${enrollmentId ?? ""}`;
    let cancelled = false;
    fetchStudentDocumentChecklist(studentId, enrollmentId).then((result) => {
      if (cancelled) return;
      setLoadedKey(key);
      if (result.ok) {
        setChecklist(result.data);
        setProblem(null);
      } else {
        setProblem({ ...result.problem, status: result.status });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [studentId, enrollmentId, canRead]);

  const handleUpload = useCallback(
    (item: StudentDocumentChecklistItemDto, file: File | null) => {
      if (!studentId || !canManage || !file) return;
      const validationError = validateStudentDocumentFile(file);
      if (validationError) {
        setFeedback({ tone: "error", title: "Archivo no válido", detail: validationError });
        return;
      }
      setFeedback(null);
      setBusyRequirementId(item.requirementId);
      startTransition(async () => {
        const result = await uploadStudentDocument(studentId, item.requirementId, file, csrfToken, {
          enrollmentId: item.scope === "Enrollment" ? (enrollmentId ?? item.enrollmentId) : null,
        });
        setBusyRequirementId(null);
        if (!result.ok) {
          setFeedback({
            tone: "error",
            title: result.problem.title,
            detail: result.problem.detail,
            status: result.status,
          });
          return;
        }
        setFeedback({
          tone: "success",
          title: `${item.displayName} cargado correctamente`,
        });
        await load();
      });
    },
    [studentId, canManage, csrfToken, enrollmentId, load],
  );

  const submitReview = useCallback(
    (
      item: StudentDocumentChecklistItemDto,
      decision: StudentDocumentReviewDecision,
      notes?: string,
    ) => {
      if (!studentId || !canManage) return;
      if (decision === "Reject" && !(notes ?? "").trim()) {
        setReviewNotesError("Indique el motivo del rechazo.");
        return;
      }
      setFeedback(null);
      setReviewNotesError(null);
      setBusyRequirementId(item.requirementId);
      startTransition(async () => {
        const result = await reviewStudentDocument(
          studentId,
          item.requirementId,
          {
            decision,
            notes: notes?.trim() || null,
            enrollmentId: item.scope === "Enrollment" ? (enrollmentId ?? item.enrollmentId) : null,
            expectedRevision: item.revision,
          },
          csrfToken,
        );
        setBusyRequirementId(null);
        if (!result.ok) {
          setFeedback({
            tone: "error",
            title: result.problem.title,
            detail: result.problem.detail,
            status: result.status,
          });
          return;
        }
        setReviewingItem(null);
        setReviewNotes("");
        const label =
          decision === "Verify"
            ? "Documento verificado"
            : decision === "Reject"
              ? "Documento rechazado"
              : "Documento exonerado (prórroga)";
        setFeedback({
          tone: "success",
          title: label,
          detail: item.displayName,
        });
        await load();
      });
    },
    [studentId, canManage, csrfToken, enrollmentId, load],
  );

  const startReviewWithNotes = useCallback(
    (
      item: StudentDocumentChecklistItemDto,
      decision: Extract<StudentDocumentReviewDecision, "Reject" | "Waive">,
    ) => {
      setReviewingItem({ item, decision });
      setReviewNotes(item.reviewNotes ?? "");
      setReviewNotesError(null);
    },
    [],
  );

  const cancelReview = useCallback(() => {
    setReviewingItem(null);
    setReviewNotes("");
    setReviewNotesError(null);
  }, []);

  const preview = useStudentDocumentPreview(studentId);

  const getFileUrl = useCallback(
    (submissionId: string) => (studentId ? studentDocumentFileUrl(studentId, submissionId) : "#"),
    [studentId],
  );

  return {
    checklist,
    loading,
    problem,
    canManage,
    isPending,
    busyRequirementId,
    reviewingItem,
    reviewNotes,
    reviewNotesError,
    setReviewNotes,
    handleUpload,
    verifyItem: (item: StudentDocumentChecklistItemDto) => submitReview(item, "Verify"),
    startReviewWithNotes,
    confirmReviewWithNotes: () => {
      if (!reviewingItem) return;
      submitReview(reviewingItem.item, reviewingItem.decision, reviewNotes);
    },
    cancelReview,
    getFileUrl,
    preview,
    reload: load,
  };
}

export type StudentDocumentsState = ReturnType<typeof useStudentDocuments>;
