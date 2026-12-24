"use client";

import { useEffect, useMemo, useState } from "react";
import { useSchoolFeedback } from "../../hooks/use-school-feedback";
import type { FeedbackToast } from "@/components/shared/hooks/use-feedback-toast";
import type { ApiResult, TeacherAssignmentDto } from "@/lib/api/types";
import {
  TEACHER_LOAD_PAGE_SIZE,
  slotKey,
  teacherLoadQueryString,
  type TeacherLoadSlotDto,
  type TeacherLoadStatus,
} from "../schemas/teacher-load";

const SEARCH_DEBOUNCE_MS = 300;

type Board<TItem> = { total: number; yearClosed: boolean; items: TItem[] };

type Options<TBoard> = {
  /** Referencia estable (función del cliente API). */
  fetchBoard: (query: string, signal?: AbortSignal) => Promise<ApiResult<TBoard>>;
  academicYearId?: string;
  /** Cambia cuando otra acción (cambiar docente, retirar) modifica la carga. */
  refreshKey: unknown;
  /** Avisa al resto del espacio académico que cambiaron las asignaciones. */
  onAssignmentsChanged: () => Promise<void> | void;
};

/** Clase a la que se le asigna un docente: un curso o una clase técnica. */
export type LoadClass = { id: string; title: string };

/**
 * Tablero de carga docente: búsqueda, filtro, páginas y asignación de docentes. Lo comparten
 * «Por curso» y «Técnicas»; cada vista pone su consulta y su petición de asignación.
 */
export function useLoadBoard<TItem, TBoard extends Board<TItem>>({
  fetchBoard,
  academicYearId,
  refreshKey,
  onAssignmentsChanged,
}: Options<TBoard>) {
  const [search, setSearchValue] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatusValue] = useState<TeacherLoadStatus>("all");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; ok: boolean; board: TBoard | null } | null>(
    null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackToast | null>(null);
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
    void fetchBoard(key.query, controller.signal).then((result) => {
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
  const loadStatus: "loading" | "ready" | "error" =
    !loaded || loaded.key !== keyText ? "loading" : loaded.ok ? "ready" : "error";
  const reload = () => setAttempt((value) => value + 1);

  async function assign(
    target: LoadClass,
    slot: TeacherLoadSlotDto,
    request: () => Promise<ApiResult<TeacherAssignmentDto>>,
  ) {
    if (busyKey) return;
    setBusyKey(slotKey(target.id, slot.subjectId));
    setFeedback(null);
    const result = await request();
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
      title: `${result.data.teacherDisplayName} dará ${slot.subjectName} en ${target.title}`,
    });
    reload();
    await onAssignmentsChanged();
  }

  return {
    board,
    items: board?.items ?? [],
    loadStatus,
    selectedId,
    editable: Boolean(board && !board.yearClosed),
    filtering: search.trim() !== "" || status !== "all",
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
    clearFilters: () => {
      setSearchValue("");
      setStatusValue("all");
      setPage(1);
    },
    page,
    pages: Math.max(1, Math.ceil((board?.total ?? 0) / TEACHER_LOAD_PAGE_SIZE)),
    setPage,
    reload,
    select: (id: string) => {
      setSelectedId(id);
      setPicking(null);
    },
    picking,
    startPicking: (classId: string, subjectId: string) => setPicking(slotKey(classId, subjectId)),
    stopPicking: () => setPicking(null),
    busyKey,
    assign,
    setFeedback,
  };
}

/** Lo que necesita una fila de materia para asignar docente, venga de un curso o de una técnica. */
export type LoadSlotControls = Pick<
  ReturnType<typeof useLoadBoard>,
  "busyKey" | "picking" | "startPicking" | "stopPicking" | "editable"
>;

export type LoadBoardFilters = Pick<
  ReturnType<typeof useLoadBoard>,
  "search" | "setSearch" | "status" | "setStatus"
>;
