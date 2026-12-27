"use client";
import { useEffect, useMemo, useState } from "react";
import type { ProblemDetails } from "@/lib/api/types";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { paginateRoster } from "../../courses/schemas/course-schemas";
import { getReportCardDocument } from "../api/report-cards-api";
import {
  defaultStudentId,
  filterReportCardStudents,
  initialPeriod,
  isStudentReady,
  type ReportCardDocumentDto,
  type ReportCardPeriod,
  type ReportCardSectionWorkspaceDto,
} from "../schemas/report-card-schemas";

const PAGE_SIZE = 10;

type Loaded = {
  key: string;
  document: ReportCardDocumentDto | null;
  problem: ProblemDetails | null;
};

export function useReportCardSection(
  workspace: ReportCardSectionWorkspaceDto,
  requestedPeriod?: string | null,
) {
  const [period, updatePeriod] = useState(() => initialPeriod(workspace.periods, requestedPeriod));
  const [selectedId, updateSelected] = useState(() => defaultStudentId(workspace.students, period));
  const [query, updateQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [unsaved, setUnsaved] = useState(false);
  const confirmLeave = useUnsavedChanges(unsaved);

  const status = workspace.periods.find((item) => item.periodCode === period)!;
  const student = workspace.students.find((item) => item.enrollmentId === selectedId) ?? null;
  const ready = !!student && isStudentReady(student, period);
  const key = `${selectedId}:${period}:${attempt}`;

  useEffect(() => {
    if (!ready || !selectedId) return;
    const controller = new AbortController();
    void getReportCardDocument(selectedId, period, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setLoaded(
        result.ok
          ? { key, document: result.data, problem: null }
          : { key, document: null, problem: { ...result.problem, status: result.status } },
      );
    });
    return () => controller.abort();
  }, [ready, selectedId, period, key]);

  const filtered = useMemo(
    () => filterReportCardStudents(workspace.students, query),
    [workspace.students, query],
  );
  const current = loaded?.key === key ? loaded : null;

  /** Cambiar de estudiante o período descarta la observación sin guardar solo si el tutor lo confirma. */
  function leave() {
    if (!confirmLeave()) return false;
    setUnsaved(false);
    return true;
  }

  return {
    period,
    status,
    changePeriod: (value: ReportCardPeriod) => {
      if (value === period || !leave()) return;
      updatePeriod(value);
      const params = new URLSearchParams(window.location.search);
      params.set("period", value);
      window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
    },
    student,
    selectStudent: (id: string) => {
      if (id !== selectedId && leave()) updateSelected(id);
    },
    ready,
    document: ready ? (current?.document ?? null) : null,
    problem: ready ? (current?.problem ?? null) : null,
    loading: ready && !current,
    retry: () => setAttempt((value) => value + 1),
    setUnsaved,
    observationSaved: (text: string) => {
      setUnsaved(false);
      setLoaded((value) =>
        value?.document
          ? { ...value, document: { ...value.document, observation: text || null } }
          : value,
      );
    },
    query,
    setQuery: (value: string) => {
      updateQuery(value);
      setPage(1);
    },
    list: paginateRoster(filtered, page, PAGE_SIZE),
    setPage,
  };
}
export type ReportCardSectionState = ReturnType<typeof useReportCardSection>;
