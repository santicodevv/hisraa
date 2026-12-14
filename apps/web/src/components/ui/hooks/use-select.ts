"use client";
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type Ref,
} from "react";
import { filterSelectOptions, type SelectOption } from "../select-types";

interface SelectBehavior {
  disabled: boolean;
  searchable: boolean;
  forwardedRef?: Ref<HTMLButtonElement>;
  onBlur?: () => void;
}

export function useSelect<Value extends string>(
  options: readonly SelectOption<Value>[],
  value: Value,
  onValueChange: (value: Value) => void,
  { disabled, searchable, forwardedRef, onBlur }: SelectBehavior,
) {
  const id = useId();
  const listId = searchable ? `${id}-options` : id;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const typeahead = useRef({ text: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<CSSProperties>({
    left: 0,
    top: 0,
    width: 0,
    maxHeight: 280,
  });
  const visibleOptions = useMemo(
    () => (searchable ? filterSelectOptions(options, query) : options),
    [options, query, searchable],
  );
  const activeDescendant =
    open && visibleOptions[activeIndex] ? `${listId}-${activeIndex}` : undefined;
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  useImperativeHandle(forwardedRef, () => triggerRef.current!, []);

  const positionMenu = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewport = searchable ? window.visualViewport : null;
    const leftEdge = (viewport?.offsetLeft ?? 0) + 12;
    const topEdge = (viewport?.offsetTop ?? 0) + 12;
    const rightEdge = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth) - 12;
    const bottomEdge = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 12;
    const width = Math.min(Math.max(rect.width, 224), rightEdge - leftEdge);
    const below = bottomEdge - rect.bottom - 8;
    const above = rect.top - topEdge - 8;
    const height = Math.min(
      (options.length || 2) * 44 + 16 + (searchable ? 60 : 0),
      searchable ? 360 : 280,
    );
    const placeBelow = below >= height || below >= above;
    const maxHeight = Math.min(height, Math.max(44, placeBelow ? below : above));
    setPosition({
      left: Math.max(leftEdge, Math.min(rect.right - width, rightEdge - width)),
      top: placeBelow ? rect.bottom + 8 : Math.max(topEdge, rect.top - maxHeight - 8),
      width,
      maxHeight,
      height: searchable ? maxHeight : undefined,
    });
    if (panelRef.current) panelRef.current.dataset.side = placeBelow ? "bottom" : "top";
  }, [options.length, searchable]);

  function close(restoreFocus = false) {
    panelRef.current?.hidePopover();
    typeahead.current = { text: "", time: 0 };
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }

  function show(index = selectedIndex) {
    if (!triggerRef.current || disabled) return;
    positionMenu();
    setQuery("");
    typeahead.current = { text: "", time: 0 };
    setActiveIndex(index);
    panelRef.current?.showPopover();
    setOpen(true);
  }

  function select(index: number) {
    const next = visibleOptions[index];
    if (!next || next.disabled || disabled) return;
    onValueChange(next.value);
    close(true);
  }

  function navigate(key: string) {
    if (!visibleOptions.length) {
      if (!open) show();
      return;
    }
    let next = open ? activeIndex : selectedIndex;
    if (key === "Home") next = 0;
    else if (key === "End") next = visibleOptions.length - 1;
    else if (open)
      next = Math.max(
        0,
        Math.min(visibleOptions.length - 1, next + (key === "ArrowDown" ? 1 : -1)),
      );
    if (open) setActiveIndex(next);
    else show(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "Tab") {
      close();
      return;
    }
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open && !searchable) select(activeIndex);
      else if (open) searchInputRef.current?.focus({ preventScroll: true });
      else show();
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      navigate(event.key);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (searchable) {
        show();
        setQuery(event.key);
        setActiveIndex(0);
        return;
      }
      const now = Date.now();
      const text = (now - typeahead.current.time < 700 ? typeahead.current.text : "") + event.key;
      typeahead.current = { text, time: now };
      const index = options.findIndex((option) =>
        option.label.toLocaleLowerCase("es").startsWith(text.toLocaleLowerCase("es")),
      );
      if (index >= 0) {
        if (open) setActiveIndex(index);
        else show(index);
      }
    }
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (visibleOptions.length) select(activeIndex);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") {
      close(true);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (visibleOptions.length) navigate(event.key);
    } else if ((event.ctrlKey || event.metaKey) && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      if (visibleOptions.length) navigate(event.key);
    }
  }

  function onControlBlur(event: FocusEvent<HTMLElement>) {
    const next = event.relatedTarget;
    if (next instanceof Node && (panelRef.current?.contains(next) || next === triggerRef.current))
      return;
    onBlur?.();
  }

  useEffect(() => {
    if (open && searchable) searchInputRef.current?.focus({ preventScroll: true });
  }, [open, searchable]);

  useEffect(() => {
    if (open)
      document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listId, open, query]);

  useEffect(() => {
    if (disabled) panelRef.current?.hidePopover();
  }, [disabled]);

  useEffect(() => {
    const hide = (event: Event) => {
      if (
        event.type === "scroll" &&
        event.target instanceof Node &&
        panelRef.current?.contains(event.target)
      )
        return;
      panelRef.current?.hidePopover();
      setOpen(false);
    };
    const resize = (event: Event) => {
      if (searchable && panelRef.current?.matches(":popover-open")) positionMenu();
      else hide(event);
    };
    const viewport = searchable ? window.visualViewport : null;
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", hide, true);
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", hide, true);
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
    };
  }, [positionMenu, searchable]);

  return {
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
    onQueryChange: (next: string) => {
      setQuery(next);
      setActiveIndex(0);
    },
    toggle: () => (open ? close() : show()),
  };
}
