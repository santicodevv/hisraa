"use client";

import { useEffect, useMemo, useState } from "react";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import type { FeedbackToast } from "@/components/shared/hooks/use-feedback-toast";
import { assignTeacher, fetchTeacherLoadBoard, updateGradePlan } from "../api/academic-api";
import {
  TEACHER_LOAD_PAGE_SIZE,
  planSubjectIds,
  resolveSelectedSection,
  samePlan,
  sectionTitle,
  slotKey,
  teacherLoadQueryString,
  togglePlanSubject,
  type TeacherLoadBoardDto,
  type TeacherLoadSectionDto,
  type TeacherLoadSlotDto,
  type TeacherLoadStatus,
} from "../schemas/teacher-load";

const SEARCH_DEBOUNCE_MS = 300;

type Options = {
  csrfToken: string;
  academicYearId?: string;
  /** Cambia cuando otra acción (cambiar docente, retirar) modifica la carga. */
  refreshKey: unknown;
  /** Avisa al resto del espacio académico que cambiaron las asignaciones. */
  onAssignmentsChanged: () => Promise<void> | void;
};

type Loaded = { key: string; ok: boolean; board: TeacherLoadBoardDto | null };

export function useTeacherLoadBoard({
  csrfToken,
  academicYearId,
  refreshKey,
  onAssignmentsChanged,
}: Options) {
  const [search, setSearchValue] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatusValue] = useState<TeacherLoadStatus>("all");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackToast | null>(null);
  const [plan, setPlan] = useState<{ section: TeacherLoadSectionDto; draft: string[] } | null>(
    null,
  );
  const [planBusy, setPlanBusy] = useState(false);
  useSchoolFeedback(feedback);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const query = teacherLoadQueryString({ academicYearId, search: debounced, status, page });
  const key = useMemo(() => ({ query, attempt, refreshKey }), [query, attempt, refreshKey]);
  const keyText = `${query}#${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    void fetchTeacherLoadBoard(key.query, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok) {
        setLoaded((previous) => ({ key: keyText, ok: false, board: previous?.board ?? null }));
        return;
      }
      const pages = Math.max(1, Math.ceil(result.data.total / TEACHER_LOAD_PAGE_SIZE));
      if (page > pages) {
        setPage(pages);
        return;
      }
      setLoaded({ key: keyText, ok: true, board: result.data });
    });
    return () => controller.abort();
    // `key` ya reúne la consulta, el reintento y el aviso de cambios externos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const board = loaded?.board ?? null;
  const loadStatus = !loaded
    ? "loading"
    : loaded.key !== keyText
      ? "loading"
      : loaded.ok
        ? "ready"
        : "error";
  const items = board?.items ?? [];
  const selected = resolveSelectedSection(items, selectedId);
  const editable = Boolean(board && !board.yearClosed);
  const reload = () => setAttempt((value) => value + 1);

  async function assign(
    section: TeacherLoadSectionDto,
    slot: TeacherLoadSlotDto,
    teacherId: string,
  ) {
    if (!teacherId || busyKey) return;
    const keyOfSlot = slotKey(section.sectionId, slot.subjectId);
    setBusyKey(keyOfSlot);
    setFeedback(null);
    const result = await assignTeacher(
      { sectionId: section.sectionId, subjectId: slot.subjectId, teacherMembershipId: teacherId },
      csrfToken,
    );
    setBusyKey(null);
    if (!result.ok) {
      setFeedback({
        tone: "error",
        title: "No se pudo asignar el docente",
        detail: result.problem.detail ?? undefined,
        status: result.status,
      });
      return;
    }
    setPicking(null);
    setFeedback({
      tone: "success",
      title: `${result.data.teacherDisplayName} dará ${slot.subjectName} en ${sectionTitle(section)}`,
    });
    reload();
    await onAssignmentsChanged();
  }

  async function savePlan() {
    if (!plan || planBusy) return;
    setPlanBusy(true);
    setFeedback(null);
    const result = await updateGradePlan(plan.section.gradeLevelId, plan.draft, csrfToken);
    setPlanBusy(false);
    if (!result.ok) {
      setFeedback({
        tone: "error",
        title: "No se pudo guardar el plan",
        detail: result.problem.detail ?? undefined,
        status: result.status,
      });
      return;
    }
    setFeedback({
      tone: "success",
      title: `Plan de ${plan.section.gradeLevelName} actualizado`,
    });
    setPlan(null);
    reload();
  }

  return {
    board,
    items,
    loadStatus,
    selected,
    editable,
    search,
    setSearch: (value: string) => {
      setSearchValue(value);
      setPage(1);
    },
    status,
    setStatus: (value: TeacherLoadStatus) => {
      setStatusValue(value);
      setPage(1);
    },
    page,
    pages: Math.max(1, Math.ceil((board?.total ?? 0) / TEACHER_LOAD_PAGE_SIZE)),
    setPage,
    reload,
    select: (sectionId: string) => {
      setSelectedId(sectionId);
      setPicking(null);
    },
    picking,
    startPicking: (section: TeacherLoadSectionDto, slot: TeacherLoadSlotDto) =>
      setPicking(slotKey(section.sectionId, slot.subjectId)),
    stopPicking: () => setPicking(null),
    busyKey,
    assign,
    plan,
    planBusy,
    planDirty: Boolean(plan && !samePlan(plan.draft, planSubjectIds(plan.section))),
    openPlan: (section: TeacherLoadSectionDto) =>
      setPlan({ section, draft: planSubjectIds(section) }),
    togglePlanSubject: (subjectId: string) =>
      setPlan((current) =>
        current ? { ...current, draft: togglePlanSubject(current.draft, subjectId) } : current,
      ),
    closePlan: () => {
      if (!planBusy) setPlan(null);
    },
    savePlan,
  };
}

export type TeacherLoadBoardState = ReturnType<typeof useTeacherLoadBoard>;
