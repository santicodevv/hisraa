"use client";
import { useState } from "react";
import type { AcademicYearDto, ProblemDetails } from "@/lib/api/types";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { prepareNextAcademicYear } from "../api/academic-api";
import { planNextYear, type NextYearPlan } from "../schemas/next-year";

/** Diálogo «Preparar año siguiente» (0% JSX): copia los cursos vacíos al año siguiente. */
export function usePrepareNextYear(
  csrfToken: string,
  years: readonly AcademicYearDto[],
  onPrepared: () => void,
) {
  const [source, setSource] = useState<AcademicYearDto | null>(null);
  const [plan, setPlan] = useState<NextYearPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success"; title: string } | null>(null);
  useSchoolFeedback(feedback);

  function open(year: AcademicYearDto) {
    setSource(year);
    setPlan(planNextYear(year, years));
    setProblem(null);
  }
  function close() {
    if (busy) return;
    setSource(null);
    setPlan(null);
  }
  function setDates(change: Partial<Pick<NextYearPlan, "startDate" | "endDate">>) {
    setPlan((current) => (current && !current.existing ? { ...current, ...change } : current));
  }

  const invalidDates =
    !!plan &&
    !plan.existing &&
    (!plan.startDate || !plan.endDate || plan.endDate <= plan.startDate);

  async function confirm() {
    if (!source || !plan || busy || invalidDates) return;
    setBusy(true);
    setProblem(null);
    const result = await prepareNextAcademicYear(
      source.id,
      plan.existing ? {} : { code: plan.code, startDate: plan.startDate, endDate: plan.endDate },
      csrfToken,
    );
    setBusy(false);
    if (!result.ok) {
      setProblem({ ...result.problem, status: result.status });
      return;
    }
    const { nextYearCode, sectionsCreated, yearCreated } = result.data;
    setFeedback({
      tone: "success",
      title: `${nextYearCode} ${yearCreated ? "creado" : "actualizado"}: ${sectionsCreated} ${
        sectionsCreated === 1 ? "curso copiado" : "cursos copiados"
      }`,
    });
    setSource(null);
    setPlan(null);
    onPrepared();
  }

  return { source, plan, busy, problem, invalidDates, open, close, setDates, confirm };
}
export type PrepareNextYearState = ReturnType<typeof usePrepareNextYear>;
