"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProblemDetails } from "@/lib/api/types";
import { searchSchoolStudents } from "../api/quick-search-api";
import {
  buildQuickSearchShortcuts,
  filterQuickSearchShortcuts,
  studentQuickSearchHref,
  type QuickSearchResultEntry,
  type StudentQuickSearchItem,
} from "../schemas/quick-search-schemas";

const SEARCH_DEBOUNCE_MS = 180;
const MAX_STUDENT_RESULTS = 6;

interface UseSchoolQuickSearchOptions {
  enabled: boolean;
  permissions: readonly string[];
  readableModules: readonly string[];
}

export function useSchoolQuickSearch({
  enabled,
  permissions,
  readableModules,
}: UseSchoolQuickSearchOptions) {
  const router = useRouter();
  const listboxId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestSeqRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [students, setStudents] = useState<StudentQuickSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const allShortcuts = useMemo(
    () => buildQuickSearchShortcuts(permissions, readableModules),
    [permissions, readableModules],
  );

  const shortcuts = useMemo(
    () => filterQuickSearchShortcuts(allShortcuts, query),
    [allShortcuts, query],
  );

  const entries = useMemo<QuickSearchResultEntry[]>(
    () => [
      ...students.map((item) => ({
        kind: "student" as const,
        id: `student:${item.id}`,
        href: studentQuickSearchHref(item.id),
        item,
      })),
      ...shortcuts.map((item) => ({
        kind: "shortcut" as const,
        id: `shortcut:${item.id}`,
        href: item.href,
        item,
      })),
    ],
    [students, shortcuts],
  );

  const closeSearch = useCallback(() => {
    setOpen(false);
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
  }, []);

  const openSearch = useCallback(() => {
    if (!enabled) return;
    setOpen(true);
    setProblem(null);
    setActiveIndex(0);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [enabled]);

  const navigateTo = useCallback(
    (href: string) => {
      closeSearch();
      setQuery("");
      router.push(href);
    },
    [closeSearch, router],
  );

  // Atajo global Cmd+K / Ctrl+K
  useEffect(() => {
    if (!enabled) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      const target = event.target as HTMLElement | null;
      if (open) {
        event.preventDefault();
        closeSearch();
        return;
      }
      if (target?.closest("input, textarea, select, [contenteditable='true'], dialog[open]")) {
        return;
      }
      event.preventDefault();
      openSearch();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [enabled, open, openSearch, closeSearch]);

  // Búsqueda en servidor con debounce y cancelación de solicitudes obsoletas
  useEffect(() => {
    if (!open || !enabled) return;

    const controller = new AbortController();
    const requestId = ++requestSeqRef.current;
    const delay = query.trim().length === 0 ? 0 : SEARCH_DEBOUNCE_MS;

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setProblem(null);
      const result = await searchSchoolStudents(query, MAX_STUDENT_RESULTS, controller.signal);
      if (controller.signal.aborted || requestSeqRef.current !== requestId) return;

      if (result.ok) {
        setStudents(result.data);
        setProblem(null);
      } else {
        setProblem(result.problem);
      }
      setLoading(false);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, enabled, query]);

  const clampedActiveIndex = entries.length === 0 ? -1 : Math.min(activeIndex, entries.length - 1);

  const handleInputKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (entries.length > 0) {
          setActiveIndex((current) => (current + 1) % entries.length);
        }
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        if (entries.length > 0) {
          setActiveIndex((current) => (current - 1 + entries.length) % entries.length);
        }
        return;
      }
      if (event.key === "Enter" && clampedActiveIndex >= 0) {
        const selected = entries[clampedActiveIndex];
        if (selected) {
          event.preventDefault();
          navigateTo(selected.href);
        }
      }
    },
    [entries, clampedActiveIndex, navigateTo],
  );

  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
    setActiveIndex(0);
  }, []);

  return {
    listboxId,
    open,
    dialogRef,
    inputRef,
    query,
    students,
    shortcuts,
    entries,
    loading,
    problem,
    activeIndex: clampedActiveIndex,
    setActiveIndex,
    openSearch,
    closeSearch,
    navigateTo,
    handleQueryChange,
    handleInputKeyDown,
  };
}
