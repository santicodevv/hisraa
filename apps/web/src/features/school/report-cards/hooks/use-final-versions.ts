"use client";
import { useState } from "react";
import type { ProblemDetails, ReportCardSnapshotDto } from "@/lib/api/types";
import { getFinalReview } from "../api/final-review-api";

/** Versiones emitidas del boletín final: se consultan solo cuando el tutor las pide. */
export function useFinalVersions(sectionId: string) {
  const [open, setOpen] = useState(false);
  const [snapshots, setSnapshots] = useState<ReportCardSnapshotDto[] | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  return {
    open,
    snapshots,
    problem,
    toggle: async () => {
      setOpen(!open);
      if (open || snapshots) return;
      setProblem(null);
      const result = await getFinalReview(sectionId);
      if (result.ok) setSnapshots(result.data.snapshots);
      else setProblem({ ...result.problem, status: result.status });
    },
  };
}
