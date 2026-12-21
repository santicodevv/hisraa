"use client";
import { useState } from "react";
import type { ProblemDetails } from "@/lib/api/types";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { fetchTechnicalOptions, saveTechnicalPlan } from "../api/technical-tracks-api";
import {
  localizeTechnicalProblem,
  type TechnicalOptionsDto,
  type TechnicalTrackDto,
} from "../schemas/technical-track-schemas";
import {
  buildPlanDrafts,
  isPlanDirty,
  shortGradeName,
  toggleSubject,
  type PlanDrafts,
} from "../schemas/technical-track-view";

/** Diálogo «Plan de <técnica>»: materias técnicas por grado, guardadas grado a grado (0% JSX). */
export function useTechnicalPlan(csrfToken: string, onSaved: () => void) {
  const [track, setTrack] = useState<TechnicalTrackDto | null>(null);
  const [drafts, setDrafts] = useState<PlanDrafts>({});
  const [options, setOptions] = useState<TechnicalOptionsDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingGradeId, setSavingGradeId] = useState<string | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  useSchoolFeedback(feedback);

  async function open(next: TechnicalTrackDto) {
    setTrack(next);
    setDrafts(buildPlanDrafts(next));
    setProblem(null);
    setLoading(true);
    const result = await fetchTechnicalOptions();
    setLoading(false);
    if (!result.ok) {
      setProblem(localizeTechnicalProblem({ ...result.problem, status: result.status }));
      return;
    }
    setOptions(result.data);
  }
  function close() {
    if (savingGradeId) return;
    setTrack(null);
  }
  function toggle(gradeLevelId: string, subjectId: string) {
    setDrafts((current) => ({
      ...current,
      [gradeLevelId]: toggleSubject(current[gradeLevelId] ?? [], subjectId),
    }));
  }
  function isDirty(gradeLevelId: string) {
    const saved = track?.plans.find((plan) => plan.gradeLevelId === gradeLevelId)?.subjectIds ?? [];
    return isPlanDirty(saved, drafts[gradeLevelId] ?? []);
  }
  async function saveGrade(gradeLevelId: string) {
    if (!track || savingGradeId) return;
    setSavingGradeId(gradeLevelId);
    setProblem(null);
    const result = await saveTechnicalPlan(
      track.id,
      gradeLevelId,
      drafts[gradeLevelId] ?? [],
      csrfToken,
    );
    setSavingGradeId(null);
    if (!result.ok) {
      setProblem(localizeTechnicalProblem({ ...result.problem, status: result.status }));
      return;
    }
    const gradeName =
      result.data.plans.find((plan) => plan.gradeLevelId === gradeLevelId)?.gradeLevelName ?? "";
    setTrack(result.data);
    setFeedback({ tone: "success", title: `Plan de ${shortGradeName(gradeName)} guardado` });
    onSaved();
  }

  return {
    track,
    drafts,
    options,
    loading,
    savingGradeId,
    problem,
    open,
    close,
    toggle,
    isDirty,
    saveGrade,
  };
}
export type TechnicalPlanState = ReturnType<typeof useTechnicalPlan>;
