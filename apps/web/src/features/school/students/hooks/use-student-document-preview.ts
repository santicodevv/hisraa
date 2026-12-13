"use client";

import { useEffect, useRef, useState } from "react";
import type { ProblemDetails, StudentDocumentChecklistItemDto } from "@/lib/api/types";
import { fetchStudentDocumentFile } from "../api/student-documents-api";

const PREVIEWABLE_TYPES = ["application/pdf", "image/jpeg", "image/png"];

export type StudentDocumentPreview = {
  url: string;
  item: StudentDocumentChecklistItemDto;
  contentType: string;
};

/** Opens a student document in a private in-page preview instead of downloading it. */
export function useStudentDocumentPreview(studentId: string | null) {
  const [preview, setPreview] = useState<StudentDocumentPreview | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!preview) return;
    // Revoke after the dialog's exit animation, which still shows the file.
    return () => {
      setTimeout(() => URL.revokeObjectURL(preview.url), 400);
    };
  }, [preview]);

  useEffect(() => () => request.current?.abort(), []);

  const open = async (item: StudentDocumentChecklistItemDto) => {
    if (!studentId || !item.submissionId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setProblem(null);
    setLoadingId(item.requirementId);
    const result = await fetchStudentDocumentFile(studentId, item.submissionId, controller.signal);
    if (controller.signal.aborted) return;
    setLoadingId(null);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    if (!PREVIEWABLE_TYPES.includes(result.data.type)) {
      setProblem({
        title: "No se pudo abrir el documento",
        status: 422,
        detail: "El tipo de archivo recibido no se puede mostrar.",
      });
      return;
    }
    setPreview({ url: URL.createObjectURL(result.data), item, contentType: result.data.type });
  };

  return {
    preview,
    loadingId,
    problem,
    open,
    close: () => setPreview(null),
    dismissProblem: () => setProblem(null),
  };
}

export type StudentDocumentPreviewState = ReturnType<typeof useStudentDocumentPreview>;
