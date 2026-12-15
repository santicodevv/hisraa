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

export function useCourseDetail(
  detail: CourseDetailDto | null,
  canReadAttendance = false,
  canReadGrading = false,
  canPromote = false,
) {
  const router = useRouter();
  const search = useSearchParams();
  const tabs = useMemo(
    () => courseTabsFor(canReadAttendance, canReadGrading, canPromote),
    [canReadAttendance, canReadGrading, canPromote],
  );
  const [tab, setTab] = useState<CourseTab>(() => parseCourseTab(search.get("tab"), tabs));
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
    params.delete("period");
    if (next !== "attendance" && next !== "grading") params.delete("subject");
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
