"use client";
import { useState, useTransition } from "react";
import type { ProblemDetails } from "@/lib/api/types";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { assignTechnicalTrack } from "../api/technical-enrollment-api";
import { localizeTechnicalAssignmentProblem } from "../schemas/technical-enrollment-schemas";

/** Asigna, cambia o quita la técnica de una matrícula existente (0% JSX). */
export function useTechnicalAssignment({
  csrfToken,
  onChanged,
}: {
  csrfToken: string;
  onChanged: () => void | Promise<void>;
}) {
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  const [pending, startTransition] = useTransition();
  useSchoolFeedback(problem ? { tone: "error", ...problem } : feedback);

  function assign(enrollmentId: string, technicalTrackId: string | null) {
    if (pending) return;
    setProblem(null);
    setFeedback(null);
    startTransition(async () => {
      const result = await assignTechnicalTrack(enrollmentId, technicalTrackId, csrfToken);
      if (!result.ok) {
        setProblem(
          localizeTechnicalAssignmentProblem({ ...result.problem, status: result.status }),
        );
        return;
      }
      setFeedback({
        tone: "success",
        title: result.data.technicalTrackName
          ? `Técnica registrada: ${result.data.technicalTrackName}`
          : "Técnica quitada de la matrícula",
      });
      await onChanged();
    });
  }

  return { assign, pending, problem };
}
export type TechnicalAssignmentState = ReturnType<typeof useTechnicalAssignment>;
