"use client";
import { useState } from "react";
import type { FeedbackToast } from "@/components/shared/hooks/use-feedback-toast";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { saveReportCardObservation } from "../api/report-cards-api";
import { observationSchema, type ReportCardDocumentDto } from "../schemas/report-card-schemas";

/** Observación del tutor para un estudiante y período. El componente se monta de nuevo al cambiar de boletín. */
export function useReportCardObservation(
  document: ReportCardDocumentDto,
  csrfToken: string,
  onDirtyChange: (dirty: boolean) => void,
  onSaved: (text: string) => void,
) {
  const saved = document.observation ?? "";
  const [text, updateText] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackToast | null>(null);
  useSchoolFeedback(feedback);
  const parsed = observationSchema.safeParse(text);
  const dirty = text.trim() !== saved;
  const change = (value: string) => {
    updateText(value);
    onDirtyChange(value.trim() !== saved);
  };
  return {
    text,
    change,
    busy,
    dirty,
    error: parsed.success ? null : parsed.error.issues[0].message,
    discard: () => change(saved),
    save: async () => {
      if (!parsed.success || !dirty || busy) return;
      setBusy(true);
      setFeedback(null);
      const result = await saveReportCardObservation(
        document.enrollmentId,
        document.periodCode,
        parsed.data,
        csrfToken,
      );
      setBusy(false);
      if (!result.ok) {
        setFeedback({ tone: "error", ...result.problem, status: result.status });
        return;
      }
      updateText(parsed.data);
      setFeedback({
        tone: "success",
        title: parsed.data ? "Observación guardada" : "Observación retirada",
      });
      onSaved(parsed.data);
    },
  };
}
