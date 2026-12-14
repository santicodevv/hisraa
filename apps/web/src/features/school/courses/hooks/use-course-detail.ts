"use client";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  courseTabsFor,
  filterRoster,
  paginateRoster,
  parseCourseTab,
  type CourseDetailDto,
  type CourseTab,
} from "../schemas/course-schemas";

export function useCourseDetail(detail: CourseDetailDto | null, canReadAttendance = false) {
  const router = useRouter();
  const search = useSearchParams();
  const tabs = useMemo(() => courseTabsFor(canReadAttendance), [canReadAttendance]);
  const [tab, setTab] = useState<CourseTab>(() => parseCourseTab(search.get("tab"), tabs));
  const attendanceDirty = useRef(false);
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
  const setAttendanceDirty = useCallback((dirty: boolean) => {
    attendanceDirty.current = dirty;
  }, []);
  const confirmDiscard = useCallback(
    () =>
      !attendanceDirty.current ||
      window.confirm("Hay asistencia sin guardar. ¿Desea salir y descartarla?"),
    [],
  );
  function changeTab(value: string) {
    const next = parseCourseTab(value, tabs);
    if (next === tab || !confirmDiscard()) return;
    setTab(next);
    const params = new URLSearchParams(window.location.search);
    if (next === "students") params.delete("tab");
    else params.set("tab", next);
    if (next !== "attendance") {
      params.delete("subject");
      params.delete("date");
    }
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (params.size ? `?${params}` : ""),
    );
  }
  return {
    tab,
    tabs,
    changeTab,
    setAttendanceDirty,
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
