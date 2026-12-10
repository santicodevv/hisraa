"use client";

import { useEffect, useId, useRef } from "react";
import toast from "react-hot-toast";
import { getProblemPresentation } from "@/lib/api/problem-presentation";

export interface FeedbackToast {
  tone: "success" | "error";
  title: string;
  detail?: string;
  status?: number;
  type?: string;
  errors?: Record<string, string[]>;
}

export function useFeedbackToast(feedback: FeedbackToast | null) {
  const id = useId();
  const last = useRef<string | null>(null);
  const key = feedback ? JSON.stringify(feedback) : null;
  useEffect(() => {
    if (!feedback || !key) {
      last.current = null;
      return;
    }
    if (last.current === key) return;
    last.current = key;
    const options = { id: `feedback-${id}` };
    if (feedback.tone === "success") toast.success(feedback.title, options);
    else
      toast.error(
        getProblemPresentation({ ...feedback, status: feedback.status ?? 400 }).message,
        options,
      );
  }, [feedback, key, id]);
}
