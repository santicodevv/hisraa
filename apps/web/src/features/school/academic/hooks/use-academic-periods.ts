"use client";

import { useCallback, useRef, useState } from "react";
import { useSchoolFeedback } from "@/features/school/hooks/use-school-feedback";
import type { AcademicYearDto, ProblemDetails, UpsertAcademicPeriodItem } from "@/lib/api/types";
import { listAcademicPeriods, upsertAcademicPeriods } from "../api/academic-api";

const MS_PER_DAY = 86_400_000;
const PERIOD_COUNT = 4;

function parseIsoDateUtc(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, (month || 1) - 1, day || 1);
}

function formatIsoDateUtc(timestamp: number): string {
  const date = new Date(timestamp);
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildDefaultAcademicPeriods(year: AcademicYearDto): UpsertAcademicPeriodItem[] {
  const startMs = parseIsoDateUtc(year.startDate);
  const endMs = parseIsoDateUtc(year.endDate);
  const totalDays = Math.max(PERIOD_COUNT, Math.floor((endMs - startMs) / MS_PER_DAY) + 1);
  const baseBlock = Math.floor(totalDays / PERIOD_COUNT);
  const remainder = totalDays % PERIOD_COUNT;

  const items: UpsertAcademicPeriodItem[] = [];
  let cursorDays = 0;

  for (let index = 0; index < PERIOD_COUNT; index += 1) {
    const spanDays = baseBlock + (index < remainder ? 1 : 0);
    const blockStartMs = startMs + cursorDays * MS_PER_DAY;
    const blockEndMs =
      index === PERIOD_COUNT - 1
        ? endMs
        : Math.min(endMs, startMs + (cursorDays + Math.max(1, spanDays) - 1) * MS_PER_DAY);

    items.push({
      code: `P${index + 1}`,
      name: `Período ${index + 1}`,
      startDate: formatIsoDateUtc(blockStartMs),
      endDate: formatIsoDateUtc(Math.max(blockStartMs, blockEndMs)),
      sequenceOrder: index + 1,
      isClosed: false,
    });
    cursorDays += Math.max(1, spanDays);
  }

  return items;
}

type Feedback = { tone: "success" | "error"; title: string; detail?: string; status?: number };

export function useAcademicPeriods(csrfToken: string, onSaved?: () => void) {
  const [year, setYear] = useState<AcademicYearDto | null>(null);
  const [periods, setPeriods] = useState<UpsertAcademicPeriodItem[]>([]);
  const [suggested, setSuggested] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const loadSeq = useRef(0);

  useSchoolFeedback(feedback);

  const open = useCallback(async (targetYear: AcademicYearDto) => {
    const seq = ++loadSeq.current;
    setYear(targetYear);
    setPeriods([]);
    setSuggested(false);
    setLoading(true);
    setProblem(null);
    setValidationError(null);
    setFeedback(null);
    setIsDirty(false);

    const result = await listAcademicPeriods(targetYear.id);
    if (seq !== loadSeq.current) return;
    setLoading(false);

    if (!result.ok) {
      setProblem(result.problem);
      return;
    }

    if (result.data.length === 0) {
      setPeriods(buildDefaultAcademicPeriods(targetYear));
      setSuggested(true);
      setIsDirty(true);
      return;
    }

    const sorted = [...result.data].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
    setPeriods(
      sorted.map((period) => ({
        code: period.code,
        name: period.name,
        startDate: period.startDate,
        endDate: period.endDate,
        sequenceOrder: period.sequenceOrder,
        isClosed: period.isClosed,
      })),
    );
  }, []);

  const close = useCallback(() => {
    if (saving) return;
    loadSeq.current += 1;
    setYear(null);
    setPeriods([]);
    setSuggested(false);
    setLoading(false);
    setProblem(null);
    setValidationError(null);
    setIsDirty(false);
  }, [saving]);

  const updatePeriod = useCallback(
    (
      index: number,
      patch: Partial<Pick<UpsertAcademicPeriodItem, "name" | "startDate" | "endDate" | "isClosed">>,
    ) => {
      setPeriods((current) =>
        current.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
      );
      setIsDirty(true);
      setValidationError(null);
    },
    [],
  );

  const save = useCallback(async () => {
    if (!year || saving || loading || periods.length === 0) return;

    for (const period of periods) {
      if (!period.name.trim()) {
        setValidationError(`El nombre del período ${period.code} es obligatorio.`);
        return;
      }
      if (!period.startDate || !period.endDate) {
        setValidationError(`Indica las fechas de inicio y fin para ${period.code}.`);
        return;
      }
      if (period.startDate > period.endDate) {
        setValidationError(
          `En ${period.code}, la fecha de inicio debe ser anterior o igual a la fecha de fin.`,
        );
        return;
      }
    }

    setSaving(true);
    setProblem(null);
    setValidationError(null);
    setFeedback(null);

    const payload = periods.map((period, index) => ({
      ...period,
      name: period.name.trim(),
      sequenceOrder: index + 1,
    }));

    const result = await upsertAcademicPeriods(year.id, payload, csrfToken);
    setSaving(false);

    if (!result.ok) {
      setProblem(result.problem);
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }

    setFeedback({
      tone: "success",
      title: `Períodos del año ${year.code} guardados`,
      detail: `Se actualizaron ${result.data.length} períodos académicos.`,
    });
    setYear(null);
    setPeriods([]);
    setIsDirty(false);
    onSaved?.();
  }, [csrfToken, loading, onSaved, periods, saving, year]);

  return {
    year,
    periods,
    suggested,
    loading,
    saving,
    busy: loading || saving,
    isDirty,
    problem,
    validationError,
    open,
    close,
    updatePeriod,
    save,
  };
}

export type AcademicPeriodsState = ReturnType<typeof useAcademicPeriods>;
