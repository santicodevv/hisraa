"use client";

import { useEffect, useRef, useState } from "react";
import { useUnsavedChanges } from "@/features/platform/hooks/use-unsaved-changes";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import { paginateRecords } from "../../students/schemas/student-directory";
import type { AttendanceStatus, ProblemDetails } from "@/lib/api/types";
import { fetchTeacherAttendance, saveTeacherAttendance } from "../api/attendance-api";
import {
  ATTENDANCE_NOTE_MAX_LENGTH,
  ATTENDANCE_ROSTER_PAGE_SIZE,
  attendanceEntries,
  attendanceRoster,
  attendanceStatusCounts,
  filterAttendanceRoster,
  isAttendanceDate,
  reconcileSavedAttendance,
  shiftAttendanceDate,
  type AttendanceListFilter,
} from "../schemas/attendance-view";
import type { AttendanceDraft, AttendanceWorkspaceData } from "../schemas/attendance-types";

type Feedback = { tone: "success" | "error"; title: string; detail?: string; status?: number };

export function useAttendanceWorkspace(
  data: AttendanceWorkspaceData,
  onDirtyChange?: (dirty: boolean) => void,
) {
  const selectedCourse = data.course;
  const teacherAssignmentId = selectedCourse.teacherAssignmentId;
  const [selectedDate, setSelectedDate] = useState(data.attendanceDate);
  const [rosterSearchQuery, updateRosterSearchQuery] = useState("");
  const [rosterFilter, updateRosterFilter] = useState<AttendanceListFilter>("all");
  const [rosterPage, setRosterPage] = useState(1);
  const [overview, setOverview] = useState(() =>
    data.overview?.selectedTeacherAssignmentId === teacherAssignmentId &&
    data.overview?.selectedDate === data.attendanceDate
      ? data.overview
      : null,
  );
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraft>>({});
  const [loading, setLoading] = useState(data.canRead && !overview);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const loadOnMount = useRef(data.canRead && !overview);
  const pendingLoad = useRef<AbortController | null>(null);
  const requestVersion = useRef(0);
  const saveInFlight = useRef(false);
  const mounted = useRef(true);
  useSchoolFeedback(feedback);
  useEffect(() => {
    mounted.current = true;
    if (loadOnMount.current) void load(data.attendanceDate);
    return () => {
      mounted.current = false;
      requestVersion.current += 1;
      pendingLoad.current?.abort();
    };
    // Carga inicial única: la materia y la fecha cambian remontando el panel con otra key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const roster = attendanceRoster(overview, drafts).map((row) => ({
    ...row,
    excuseReasonMissing:
      row.effectiveStatus === "Excused" && !row.effectiveJustificationNote.trim(),
  }));
  const dirtyCount = roster.filter((row) => row.isDirty).length;
  const statusCounts = attendanceStatusCounts(roster);
  const filteredRoster = filterAttendanceRoster(roster, rosterSearchQuery, rosterFilter);
  const rosterPagination = paginateRecords(filteredRoster, rosterPage, ATTENDANCE_ROSTER_PAGE_SIZE);
  const rosterStartIndex = (rosterPagination.page - 1) * ATTENDANCE_ROSTER_PAGE_SIZE;
  const confirmLeave = useUnsavedChanges(dirtyCount > 0);
  useEffect(() => onDirtyChange?.(dirtyCount > 0), [dirtyCount, onDirtyChange]);
  const today = data.today ?? data.attendanceDate;
  const readonlyReason = selectedCourse.isAcademicYearClosed
    ? "Este año escolar está cerrado. Puedes consultar la asistencia registrada."
    : !data.canRecord
      ? "Tu acceso permite consultar la asistencia. No puedes registrar cambios."
      : selectedDate > today
        ? "La asistencia de una fecha futura solo está disponible para consulta."
        : null;
  const canEdit = Boolean(
    data.canRead &&
    data.canRecord &&
    overview &&
    overview.selectedTeacherAssignmentId === teacherAssignmentId &&
    overview.selectedDate === selectedDate &&
    overview.selectedSectionId === selectedCourse.sectionId &&
    !readonlyReason &&
    !loading &&
    !saving,
  );

  async function load(date: string) {
    if (!data.canRead) return;
    pendingLoad.current?.abort();
    const controller = new AbortController();
    pendingLoad.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]);
    const version = ++requestVersion.current;
    setLoading(true);
    setProblem(null);
    const nextOverview = await fetchTeacherAttendance(teacherAssignmentId, date, signal);
    if (!mounted.current || version !== requestVersion.current) return;
    const validOverview =
      nextOverview.ok &&
      nextOverview.data.selectedTeacherAssignmentId === teacherAssignmentId &&
      nextOverview.data.selectedDate === date;
    setOverview(validOverview ? nextOverview.data : null);
    setDrafts({});
    setProblem(
      !nextOverview.ok
        ? { ...nextOverview.problem, status: nextOverview.status }
        : !validOverview
          ? {
              title: "La lista recibida no corresponde al curso y la fecha seleccionados",
              status: 409,
            }
          : null,
    );
    setLoading(false);
  }

  function changeDate(date: string) {
    if (saveInFlight.current || date === selectedDate || !isAttendanceDate(date) || !confirmLeave())
      return;
    setSelectedDate(date);
    updateRosterFilter("all");
    setRosterPage(1);
    setFeedback(null);
    setDrafts({});
    const params = new URLSearchParams(window.location.search);
    params.set("date", date);
    window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
    void load(date);
  }

  function stepDate(deltaDays: -1 | 1) {
    const next = shiftAttendanceDate(selectedDate, deltaDays);
    if (!next) return;
    if (deltaDays > 0 && next > today) return;
    changeDate(next);
  }

  function discardDrafts() {
    if (!canEdit || !dirtyCount) return;
    setDrafts({});
    setFeedback(null);
  }

  function refresh() {
    if (!saveInFlight.current && confirmLeave()) {
      setFeedback(null);
      void load(selectedDate);
    }
  }

  function setStudentStatus(enrollmentId: string, status: AttendanceStatus) {
    if (!canEdit || !roster.some((row) => row.enrollmentId === enrollmentId && !row.isSaved))
      return;
    setDrafts((previous) => ({
      ...previous,
      [enrollmentId]: {
        status,
        justificationNote:
          previous[enrollmentId]?.justificationNote ??
          overview?.roster.find((row) => row.enrollmentId === enrollmentId)?.justificationNote ??
          "",
      },
    }));
  }

  function setStudentNote(enrollmentId: string, justificationNote: string) {
    if (!canEdit || !roster.some((row) => row.enrollmentId === enrollmentId && !row.isSaved))
      return;
    setDrafts((previous) => ({
      ...previous,
      [enrollmentId]: {
        status:
          previous[enrollmentId]?.status ??
          overview?.roster.find((row) => row.enrollmentId === enrollmentId)?.status ??
          null,
        justificationNote,
      },
    }));
  }

  function completePending() {
    if (!canEdit) return;
    setDrafts((previous) => {
      const next = { ...previous };
      for (const row of roster)
        if (!row.isSaved && row.effectiveStatus === null)
          next[row.enrollmentId] = {
            status: "Present",
            justificationNote: row.effectiveJustificationNote,
          };
      return next;
    });
  }

  async function save() {
    if (!canEdit || !overview || saveInFlight.current || !dirtyCount) return;
    const missingExcuse = roster.find((row) => row.isDirty && row.excuseReasonMissing);
    if (missingExcuse) {
      setFeedback({
        tone: "error",
        title: "El motivo de la excusa es obligatorio",
        detail: `Indica el motivo de la excusa de ${missingExcuse.studentFullName} antes de guardar.`,
      });
      return;
    }
    if (
      roster.some(
        (row) =>
          row.isDirty &&
          (row.effectiveStatus === null ||
            row.effectiveJustificationNote.trim().length > ATTENDANCE_NOTE_MAX_LENGTH),
      )
    ) {
      setFeedback({
        tone: "error",
        title: "Revisa los cambios de asistencia",
        detail:
          "Elige un estado para cada estudiante modificado y limita las observaciones a 300 caracteres.",
      });
      return;
    }
    saveInFlight.current = true;
    setSaving(true);
    setFeedback(null);
    const result = await saveTeacherAttendance(
      {
        teacherAssignmentId,
        sectionId: selectedCourse.sectionId,
        attendanceDate: selectedDate,
        entries: attendanceEntries(roster),
      },
      data.csrfToken,
    );
    saveInFlight.current = false;
    if (!mounted.current) return;
    setSaving(false);
    if (!result.ok) {
      setFeedback({ tone: "error", ...result.problem, status: result.status });
      return;
    }
    const saved = reconcileSavedAttendance(overview, roster);
    setOverview(saved);
    setDrafts({});
    setFeedback({
      tone: "success",
      title: "Asistencia guardada",
      detail: `${selectedCourse.subjectName} · ${selectedCourse.sectionLabel}`,
    });
  }

  return {
    data,
    selectedDate,
    today,
    selectedCourse,
    overview,
    problem,
    roster,
    rosterPagination,
    rosterStartIndex,
    rosterSearchQuery,
    setRosterSearchQuery: (query: string) => {
      updateRosterSearchQuery(query);
      setRosterPage(1);
    },
    rosterFilter,
    setRosterFilter: (filter: AttendanceListFilter) => {
      updateRosterFilter(filter);
      setRosterPage(1);
    },
    statusCounts,
    setRosterPage,
    dirtyCount,
    pendingCount: statusCounts.pending,
    canEdit,
    readonlyReason,
    loading,
    saving,
    feedback,
    changeDate,
    stepDate,
    goToToday: () => changeDate(today),
    discardDrafts,
    refresh,
    setStudentStatus,
    setStudentNote,
    completePending,
    save,
  };
}

export type AttendanceWorkspaceState = ReturnType<typeof useAttendanceWorkspace>;
