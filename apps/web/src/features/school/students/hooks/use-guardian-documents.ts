"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { ProblemDetails } from "@/lib/api/types";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import {
  fetchGuardianIdentityDocument,
  fetchGuardianIdentityFile,
  saveGuardianIdentityDocument,
  verifyGuardianIdentityDocument,
} from "../api/guardian-documents-api";
import {
  validateGuardianDocumentFiles,
  type GuardianDocumentMode,
  type GuardianIdentityDocumentDto,
  type GuardianIdentityFileDto,
} from "../schemas/guardian-documents";

export function useGuardianDocuments({
  csrfToken,
  canRead,
  canManage,
}: {
  csrfToken: string;
  canRead: boolean;
  canManage: boolean;
}) {
  const [guardian, setGuardian] = useState<{ id: string; fullName: string } | null>(null);
  const [document, setDocument] = useState<GuardianIdentityDocumentDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [feedback, setFeedback] = useState<Parameters<typeof useSchoolFeedback>[0]>(null);
  useSchoolFeedback(feedback);
  const [mode] = useState<GuardianDocumentMode>("images");
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [frontPreviewUrl, setFrontPreviewUrl] = useState<string | null>(null);
  const [backPreviewUrl, setBackPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; file: GuardianIdentityFileDto } | null>(
    null,
  );
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const [isReplacing, setIsReplacing] = useState(false);
  const generation = useRef(0);
  const submitting = useRef(false);
  const previewRequest = useRef<AbortController | null>(null);
  const replacementFocus = useRef<string | null>(null);

  useEffect(() => {
    if (replacementFocus.current) {
      window.document.getElementById(replacementFocus.current)?.focus();
      replacementFocus.current = null;
    }
  }, [isReplacing]);

  useEffect(() => {
    if (!guardian || !canRead) return;
    const controller = new AbortController();
    const current = generation.current;
    void fetchGuardianIdentityDocument(guardian.id, controller.signal).then((result) => {
      if (controller.signal.aborted || current !== generation.current) return;
      setLoading(false);
      if (result.ok) setDocument(result.data);
      else setProblem(result.problem);
    });
    return () => controller.abort();
  }, [guardian, canRead]);

  useEffect(
    () => () => {
      if (frontPreviewUrl) URL.revokeObjectURL(frontPreviewUrl);
    },
    [frontPreviewUrl],
  );
  useEffect(
    () => () => {
      if (backPreviewUrl) URL.revokeObjectURL(backPreviewUrl);
    },
    [backPreviewUrl],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  useEffect(
    () => () => {
      generation.current++;
      previewRequest.current?.abort();
    },
    [],
  );

  const open = useCallback(
    (id: string, fullName: string) => {
      if (!canRead || submitting.current) return;
      generation.current++;
      previewRequest.current?.abort();
      setPreview(null);
      setPreviewLoadingId(null);
      setGuardian({ id, fullName });
      setDocument(null);
      setLoading(true);
      setProblem(null);
      setFeedback(null);
      setFileError(null);
      setFront(null);
      setBack(null);
      setFrontPreviewUrl(null);
      setBackPreviewUrl(null);
      setReviewConfirmed(false);
      setInputKey((key) => key + 1);
      setIsReplacing(false);
    },
    [canRead],
  );

  const close = useCallback(() => {
    if (submitting.current) return;
    generation.current++;
    previewRequest.current?.abort();
    setGuardian(null);
    setDocument(null);
    setPreview(null);
    setFront(null);
    setBack(null);
    setFrontPreviewUrl(null);
    setBackPreviewUrl(null);
  }, []);

  const selectFront = (file: File | null) => {
    setFront(file);
    setFrontPreviewUrl(file ? URL.createObjectURL(file) : null);
    setFileError(null);
  };
  const selectBack = (file: File | null) => {
    setBack(file);
    setBackPreviewUrl(file ? URL.createObjectURL(file) : null);
    setFileError(null);
  };
  const startReplacement = () => {
    replacementFocus.current = "guardian-identity-front";
    setIsReplacing(true);
    setFeedback(null);
  };
  const cancelReplacement = () => {
    replacementFocus.current = "guardian-identity-replace";
    setIsReplacing(false);
    setFront(null);
    setBack(null);
    setFrontPreviewUrl(null);
    setBackPreviewUrl(null);
    setFileError(null);
    setInputKey((key) => key + 1);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || !guardian || !document || submitting.current) return;
    const error = validateGuardianDocumentFiles("images", [front, back]);
    setFileError(error);
    if (error) return;
    previewRequest.current?.abort();
    setPreviewLoadingId(null);
    setPreview(null);
    const body = new FormData();
    if (document.version) body.set("expectedVersion", document.version);
    if (front && back) {
      body.set("front", front);
      body.set("back", back);
    }
    submitting.current = true;
    setBusy(true);
    setProblem(null);
    setFeedback(null);
    const current = generation.current;
    const result = await saveGuardianIdentityDocument(guardian.id, body, csrfToken);
    submitting.current = false;
    if (current !== generation.current) return;
    setBusy(false);
    if (result.ok) {
      setDocument(result.data);
      setFront(null);
      setBack(null);
      setFrontPreviewUrl(null);
      setBackPreviewUrl(null);
      setPreview(null);
      setReviewConfirmed(false);
      setInputKey((key) => key + 1);
      setFeedback({
        tone: "success",
        title: "Documentos guardados. Quedan pendientes de revisión.",
      });
      setIsReplacing(false);
    } else setFeedback({ tone: "error", ...result.problem, status: result.status });
  };

  const viewFile = async (file: GuardianIdentityFileDto) => {
    if (!canRead || !guardian || busy || submitting.current) return;
    previewRequest.current?.abort();
    const controller = new AbortController();
    previewRequest.current = controller;
    setPreview(null);
    setPreviewLoadingId(file.id);
    setProblem(null);
    const result = await fetchGuardianIdentityFile(guardian.id, file.id, controller.signal);
    if (controller.signal.aborted) return;
    setPreviewLoadingId(null);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    if (
      !["application/pdf", "image/jpeg", "image/png"].includes(result.data.type) ||
      result.data.type !== file.contentType
    ) {
      setProblem({
        title: "No se pudo abrir el documento",
        status: 422,
        detail: "El tipo recibido no corresponde al documento guardado.",
      });
      return;
    }
    setPreview({ url: URL.createObjectURL(result.data), file });
  };

  const verify = async () => {
    if (!canManage || !guardian || !document?.version || !reviewConfirmed || submitting.current)
      return;
    previewRequest.current?.abort();
    setPreviewLoadingId(null);
    submitting.current = true;
    setBusy(true);
    setProblem(null);
    setFeedback(null);
    const current = generation.current;
    const result = await verifyGuardianIdentityDocument(guardian.id, document.version, csrfToken);
    submitting.current = false;
    if (current !== generation.current) return;
    setBusy(false);
    if (result.ok) {
      setDocument(result.data);
      setReviewConfirmed(false);
      setFeedback({ tone: "success", title: "Documento marcado como verificado." });
    } else setFeedback({ tone: "error", ...result.problem, status: result.status });
  };

  return {
    guardian,
    document,
    canRead,
    canManage,
    loading,
    busy,
    problem,
    feedback,
    mode,
    front,
    back,
    frontPreviewUrl,
    backPreviewUrl,
    setFront: selectFront,
    setBack: selectBack,
    fileError,
    preview,
    previewLoadingId,
    reviewConfirmed,
    setReviewConfirmed,
    inputKey,
    isReplacing,
    startReplacement,
    cancelReplacement,
    open,
    close,
    save,
    viewFile,
    verify,
  };
}

export type GuardianDocumentsState = ReturnType<typeof useGuardianDocuments>;
