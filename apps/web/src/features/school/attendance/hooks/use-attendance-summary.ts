"use client";

import { useEffect, useRef, useState } from "react";
import type { ProblemDetails } from "@/lib/api/types";
import { fetchAttendanceSummary } from "../api/attendance-api";
import type { CourseAttendanceSummaryDto } from "../schemas/attendance-types";
import { isAttendanceDate } from "../schemas/attendance-view";
import { paginateRecords } from "../../students/schemas/student-directory";

export function useAttendanceSummary(teacherAssignmentId: string, initialDate: string) {
  const [startDate, setStartDate] = useState(initialDate);
  const [endDate, setEndDate] = useState(initialDate);
  const [summary, setSummary] = useState<CourseAttendanceSummaryDto | null>(null);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function load() {
    request.current?.abort();
    setProblem(null);
    setSummary(null);
    if (!isAttendanceDate(startDate) || !isAttendanceDate(endDate) || startDate > endDate) {
      setLoading(false);
      setProblem({
        title: "Rango de fechas inválido",
        status: 400,
        detail: "Selecciona fechas válidas y una fecha final igual o posterior al inicio.",
      });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    const result = await fetchAttendanceSummary(
      teacherAssignmentId,
      startDate,
      endDate,
      AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
    );
    if (controller.signal.aborted) return;
    setLoading(false);
    if (!result.ok) {
      setProblem({ ...result.problem, status: result.status });
      return;
    }
    if (
      result.data.teacherAssignmentId !== teacherAssignmentId ||
      result.data.startDate !== startDate ||
      result.data.endDate !== endDate
    ) {
      setProblem({
        title: "Resumen no disponible",
        status: 409,
        detail: "El resumen recibido no corresponde al curso y rango seleccionados.",
      });
      return;
    }
    setSummary(result.data);
    setPage(1);
  }

  function changeRange(field: "start" | "end", value: string) {
    request.current?.abort();
    setLoading(false);
    setSummary(null);
    setProblem(null);
    if (field === "start") setStartDate(value);
    else setEndDate(value);
  }

  return {
    startDate,
    endDate,
    summary,
    problem,
    loading,
    load,
    changeRange,
    list: paginateRecords(summary?.students ?? [], page),
    setPage,
  };
}
