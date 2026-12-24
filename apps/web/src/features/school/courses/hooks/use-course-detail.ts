"use client";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { isAttendanceDate } from "../../attendance/schemas/attendance-view";
import {
  courseTabsFor,
  filterRoster,
  ownCourseSubjects,
  paginateRoster,
  parseCourseTab,
  type CourseDetailDto,
  type CourseTab,
} from "../schemas/course-schemas";

function validAttendanceDate(value: string | null, today: string) {
  return value && isAttendanceDate(value) && value <= today ? value : today;
}

export function useCourseDetail(
  detail: Pick<CourseDetailDto, "students" | "subjects"> | null,
  canReadAttendance = false,
  canReadGrading = false,
  canPromote = false,
  attendanceToday = "",
) {
  const router = useRouter();
  const search = useSearchParams();
  const tabs = useMemo(
    () => courseTabsFor(canReadAttendance, canReadGrading, canPromote),
    [canReadAttendance, canReadGrading, canPromote],
  );
  const [tab, setTab] = useState<CourseTab>(() => parseCourseTab(search.get("tab"), tabs));
  const ownAttendanceSubjects = useMemo(
    () => ownCourseSubjects(detail?.subjects ?? []),
    [detail?.subjects],
  );
  const [attendanceSubjectId, setAttendanceSubjectId] = useState<string | null>(() => {
    const requested = search.get("subject");
    return (
      ownAttendanceSubjects.find((subject) => subject.teacherAssignmentId === requested)
        ?.teacherAssignmentId ??
      ownAttendanceSubjects[0]?.teacherAssignmentId ??
      null
    );
  });
  const [attendanceDate, setAttendanceDate] = useState(() =>
    validAttendanceDate(search.get("date"), attendanceToday),
  );
  const unsaved = useRef(false);
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(1);
  const [refreshing, startRefresh] = useTransition();
  const students = useMemo(
    () => filterRoster(detail?.students ?? [], query),
    [detail?.students, query],
  );
  const roster = useMemo(() => paginateRoster(students, page), [students, page]);
  function setQuery(value: string) {
    setQueryState(value);
    setPage(1);
  }
  const setUnsaved = useCallback((dirty: boolean) => {
    unsaved.current = dirty;
  }, []);
  const confirmDiscard = useCallback(
    () =>
      !unsaved.current ||
      window.confirm(
        tab === "grading"
          ? "Hay calificaciones sin guardar. ¿Desea salir y descartarlas?"
          : "Hay asistencia sin guardar. ¿Desea salir y descartarla?",
      ),
    [tab],
  );
  function changeTab(value: string) {
    const next = parseCourseTab(value, tabs);
    if (next === tab || !confirmDiscard()) return;
    setTab(next);
    const params = new URLSearchParams(window.location.search);
    if (next === "students") params.delete("tab");
    else params.set("tab", next);
    params.delete("date");
    setAttendanceDate(attendanceToday);
    params.delete("period");
    if (next !== "attendance" && next !== "grading") params.delete("subject");
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (params.size ? `?${params}` : ""),
    );
  }
  function changeAttendanceSubject(next: string) {
    if (next === attendanceSubjectId || !confirmDiscard()) return;
    setAttendanceSubjectId(next);
    const params = new URLSearchParams(window.location.search);
    params.set("subject", next);
    window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
  }
  function changeAttendanceDate(next: string) {
    if (
      next === attendanceDate ||
      !isAttendanceDate(next) ||
      next > attendanceToday ||
      !confirmDiscard()
    )
      return;
    setAttendanceDate(next);
    const params = new URLSearchParams(window.location.search);
    params.set("date", next);
    window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
  }
  return {
    tab,
    tabs,
    changeTab,
    ownAttendanceSubjects,
    attendanceSubjectId,
    changeAttendanceSubject,
    attendanceDate,
    changeAttendanceDate,
    setUnsaved,
    confirmDiscard,
    query,
    setQuery,
    students,
    roster,
    setPage,
    refreshing,
    refresh: () => startRefresh(() => router.refresh()),
  };
}
export type CourseDetailState = ReturnType<typeof useCourseDetail>;
