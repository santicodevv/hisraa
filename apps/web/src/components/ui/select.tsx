"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";
import { useSelect } from "./hooks/use-select";
import type { SelectOption } from "./select-types";
import styles from "./select.module.css";

export type { SelectOption } from "./select-types";

export interface SelectProps<Value extends string = string> extends Pick<
  ComponentProps<"button">,
  "id" | "name" | "autoFocus" | "ref" | "aria-invalid" | "aria-describedby"
> {
  options: readonly SelectOption<Value>[];
  value: Value;
  onValueChange: (value: Value) => void;
  "aria-label": string;
  leadingLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  allowEmpty?: boolean;
  emptyMessage?: string;
  onBlur?: () => void;
}

export function Select<Value extends string>({
  options,
  value,
  onValueChange,
  "aria-label": label,
  leadingLabel,
  placeholder = "Selecciona una opción",
  disabled = false,
  className,
  searchable = false,
  searchPlaceholder = "Buscar opciones…",
  allowEmpty = false,
  emptyMessage = "No hay opciones disponibles.",
  onBlur,
  id: controlId,
  name,
  autoFocus,
  ref,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: SelectProps<Value>) {
  const isDisabled = disabled || (!allowEmpty && !options.length);
  const {
    id,
    listId,
    triggerRef,
    panelRef,
    searchInputRef,
    open,
    setOpen,
    activeIndex,
    activeDescendant,
    setActiveIndex,
    position,
    select,
    onKeyDown,
    onSearchKeyDown,
    onControlBlur,
    query,
    visibleOptions,
    onQueryChange,
    toggle,
  } = useSelect(options, value, onValueChange, {
    disabled: isDisabled,
    searchable,
    forwardedRef: ref,
    onBlur,
  });
  const selected = options.find((option) => option.value === value);
  return (
    <>
      <button
        ref={triggerRef}
        id={controlId}
        name={name}
        autoFocus={autoFocus}
        type="button"
        role={searchable ? undefined : "combobox"}
        aria-label={label}
        aria-haspopup={searchable ? "dialog" : "listbox"}
        aria-controls={id}
        aria-expanded={open}
        aria-activedescendant={searchable ? undefined : activeDescendant}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        disabled={isDisabled}
        onClick={toggle}
        onKeyDown={onKeyDown}
        onBlur={onControlBlur}
        className={cn(
          "border-school-border bg-school-surface rounded-school-control text-school-ink disabled:text-school-muted flex min-h-11 max-w-full items-center gap-2.5 border-[1.5px] px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-4 disabled:cursor-not-allowed",
          styles.trigger,
          className,
        )}
      >
        {leadingLabel && (
          <span className="text-school-secondary text-school-small shrink-0">{leadingLabel}</span>
        )}
        <span className="text-school-button min-w-0 truncate font-semibold">
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown aria-hidden="true" className="text-school-secondary ml-auto size-4 shrink-0" />
      </button>
      <div
        ref={panelRef}
        id={id}
        popover="auto"
        inert={!open}
        aria-hidden={!open}
        role={searchable ? "dialog" : "listbox"}
        aria-label={label}
        onToggle={(event) => setOpen(event.newState === "open")}
        style={position}
        className={cn(
          "border-school-border bg-school-surface text-school-ink rounded-school-control fixed m-0 overflow-y-auto border-[1.5px] p-1.5 shadow-lg shadow-black/10",
          styles.panel,
          searchable && styles.searchablePanel,
        )}
      >
        {searchable && (
          <div className={styles.searchHeader}>
            <Search aria-hidden="true" className={styles.searchIcon} />
            <Input
              ref={searchInputRef}
              role="combobox"
              aria-label={searchPlaceholder}
              aria-autocomplete="list"
              aria-haspopup="listbox"
              aria-controls={listId}
              aria-expanded={open}
              aria-activedescendant={activeDescendant}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              autoComplete="off"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={onSearchKeyDown}
              onBlur={onControlBlur}
              className={styles.searchInput}
            />
          </div>
        )}
        <div className={searchable ? styles.optionsViewport : undefined}>
          <div
            id={searchable ? listId : undefined}
            role={searchable ? "listbox" : undefined}
            aria-label={searchable ? label : undefined}
          >
            {visibleOptions.map((option, index) => (
              <div
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.value === value}
                aria-disabled={option.disabled || undefined}
                onPointerMove={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(index)}
                className={cn(
                  "text-school-button rounded-school-control flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 font-medium",
                  index === activeIndex && !option.disabled && "bg-school-subtle",
                  option.disabled && "text-school-muted cursor-not-allowed",
                )}
              >
                <span className="min-w-0 break-words">{option.label}</span>
                {option.value === value && <Check aria-hidden="true" className="size-4 shrink-0" />}
              </div>
            ))}
          </div>
          {!visibleOptions.length && (
            <p
              role="status"
              className="text-school-secondary text-school-small px-3 py-5 text-center"
            >
              {options.length ? "No se encontraron coincidencias." : emptyMessage}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
