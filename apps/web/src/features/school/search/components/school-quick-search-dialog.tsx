"use client";

import type { KeyboardEvent, RefObject } from "react";
import {
  CalendarRange,
  ChartColumn,
  ClipboardCheck,
  GraduationCap,
  Layers3,
  LoaderCircle,
  User,
  Users,
  X,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import type { ProblemDetails } from "@/lib/api/types";
import {
  studentQuickSearchHref,
  type QuickSearchResultEntry,
  type QuickSearchShortcut,
  type QuickSearchShortcutIcon,
  type StudentQuickSearchItem,
} from "../schemas/quick-search-schemas";
import styles from "./school-quick-search.module.css";

const SHORTCUT_ICONS: Record<QuickSearchShortcutIcon, typeof Users> = {
  users: Users,
  "graduation-cap": GraduationCap,
  "clipboard-check": ClipboardCheck,
  "chart-column": ChartColumn,
  "calendar-range": CalendarRange,
  layers: Layers3,
};

export interface SchoolQuickSearchDialogProps {
  listboxId: string;
  contextLabel?: string;
  dialogRef: RefObject<HTMLDialogElement | null>;
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  students: readonly StudentQuickSearchItem[];
  shortcuts: readonly QuickSearchShortcut[];
  entries: readonly QuickSearchResultEntry[];
  loading: boolean;
  problem: ProblemDetails | null;
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onQueryChange: (value: string) => void;
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onClose: () => void;
  onSelect: (href: string) => void;
}

export function SchoolQuickSearchDialog({
  listboxId,
  contextLabel = "Inicio",
  dialogRef,
  inputRef,
  query,
  students,
  shortcuts,
  entries,
  loading,
  problem,
  activeIndex,
  onActiveIndexChange,
  onQueryChange,
  onInputKeyDown,
  onClose,
  onSelect,
}: SchoolQuickSearchDialogProps) {
  const hasQuery = query.trim().length > 0;
  const studentCount = students.length;

  return (
    <Dialog
      ref={dialogRef}
      aria-labelledby="school-quick-search-title"
      className={styles.dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.surface}>
        <h2 id="school-quick-search-title" className="sr-only">
          Búsqueda rápida
        </h2>

        <div className={styles.header}>
          <div className={styles.contextRow}>
            <span className={styles.contextBadge}>{contextLabel}</span>
          </div>
          <div className={styles.inputRow}>
            <input
              ref={inputRef}
              type="search"
              role="combobox"
              aria-expanded="true"
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-activedescendant={
                activeIndex >= 0 && entries[activeIndex]
                  ? `${listboxId}-opt-${activeIndex}`
                  : undefined
              }
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={onInputKeyDown}
              placeholder="Escribe un nombre, matrícula o sección…"
              className={styles.input}
              autoComplete="off"
              spellCheck={false}
            />
            {loading && <LoaderCircle size={16} className={styles.spinner} aria-hidden="true" />}
            {hasQuery && (
              <button
                type="button"
                className={styles.clearButton}
                aria-label="Limpiar búsqueda"
                onClick={() => {
                  onQueryChange("");
                  inputRef.current?.focus();
                }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div id={listboxId} role="listbox" className={styles.body}>
          {problem && (
            <p className={styles.message} role="alert">
              {problem.detail ?? problem.title}
            </p>
          )}

          {loading && students.length === 0 ? (
            <div className={styles.group} aria-live="polite" aria-busy="true">
              <p className={styles.groupLabel}>Estudiantes</p>
              <div className={styles.skeletonList}>
                {[0, 1, 2].map((index) => (
                  <div key={index} className={styles.skeletonRow} />
                ))}
              </div>
            </div>
          ) : students.length > 0 ? (
            <div className={styles.group}>
              <p className={styles.groupLabel}>Estudiantes</p>
              {students.map((student, index) => {
                const isActive = activeIndex === index;
                const secondary = student.latestSectionLabel ?? student.primaryGuardianName;
                return (
                  <button
                    key={student.id}
                    id={`${listboxId}-opt-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    data-active={isActive}
                    className={styles.row}
                    onPointerEnter={() => onActiveIndexChange(index)}
                    onClick={() => onSelect(studentQuickSearchHref(student.id))}
                  >
                    <span className={styles.rowIcon} aria-hidden="true">
                      <User size={16} strokeWidth={1.8} />
                    </span>
                    <span className={styles.rowLabel}>
                      {student.fullName}
                      {!student.isActive && <span className={styles.inactiveTag}>Inactivo</span>}
                    </span>
                    <span className={styles.rowRight}>
                      {secondary && <span className={styles.rowMeta}>{secondary}</span>}
                      <span className={styles.codeCap}>{student.studentCode}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            !problem && (
              <p className={styles.message}>
                {hasQuery
                  ? `Sin estudiantes que coincidan con “${query.trim()}”.`
                  : "Aún no hay estudiantes registrados."}
              </p>
            )
          )}

          {shortcuts.length > 0 && (
            <div className={styles.group}>
              <p className={styles.groupLabel}>Accesos</p>
              {shortcuts.map((shortcut, shortcutIndex) => {
                const optionIndex = studentCount + shortcutIndex;
                const isActive = activeIndex === optionIndex;
                const Icon = SHORTCUT_ICONS[shortcut.icon];
                return (
                  <button
                    key={shortcut.id}
                    id={`${listboxId}-opt-${optionIndex}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    data-active={isActive}
                    className={styles.row}
                    onPointerEnter={() => onActiveIndexChange(optionIndex)}
                    onClick={() => onSelect(shortcut.href)}
                  >
                    <span className={styles.rowIcon} aria-hidden="true">
                      <Icon size={16} strokeWidth={1.8} />
                    </span>
                    <span className={styles.rowLabel}>{shortcut.label}</span>
                    <span className={styles.rowRight}>
                      <span className={styles.rowMeta}>{shortcut.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
