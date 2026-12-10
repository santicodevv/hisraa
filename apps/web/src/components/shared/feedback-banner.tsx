"use client";
import { useFeedbackToast } from "./hooks/use-feedback-toast";
import type { ProblemDetails } from "@/lib/api/types";
export function FeedbackBanner({
  successMessage,
  problem,
}: {
  successTitle?: string;
  successMessage: string | null;
  problem: ProblemDetails | null;
}) {
  useFeedbackToast(
    problem
      ? { tone: "error", ...problem }
      : successMessage
        ? { tone: "success", title: successMessage }
        : null,
  );
  return null;
}
