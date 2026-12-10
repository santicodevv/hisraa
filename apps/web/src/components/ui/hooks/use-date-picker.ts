"use client";

import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import {
  addCalendarMonths,
  calendarDateTime,
  calendarKeyDate,
  calendarMonth,
  clampCalendarDay,
  isCalendarDayAvailable,
  isCalendarValueAvailable,
  parseCalendarDate,
  todayCalendarIso,
} from "../calendar-date";
import type { DatePickerProps } from "../date-picker-types";

export function useDatePicker({
  value,
  onValueChange,
  onBlur,
  disabled = false,
  type = "date",
  min,
  max,
  ref,
}: DatePickerProps) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // El panel cerrado usa una fecha estable para que SSR no dependa de la zona horaria.
  const initial = parseCalendarDate(value) ? value.slice(0, 10) : "2000-01-01";
  const [activeDate, setActiveDate] = useState(initial);
  const [draftDay, setDraftDay] = useState(parseCalendarDate(value) ? value.slice(0, 10) : "");
  const [draftTime, setDraftTime] = useState(value.includes("T") ? value.slice(11) : "00:00");
  const [yearText, setYearText] = useState(initial.slice(0, 4));
  const [position, setPosition] = useState<CSSProperties>({
    left: 0,
    top: 0,
    width: 328,
    maxHeight: 480,
  });
  const focusDay = useRef(false);
  useImperativeHandle(ref, () => triggerRef.current!, []);

  const positionPanel = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewport = window.visualViewport;
    const left = (viewport?.offsetLeft ?? 0) + 8;
    const top = (viewport?.offsetTop ?? 0) + 8;
    const right = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth) - 8;
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 8;
    const width = Math.min(328, right - left);
    const height = Math.min(type === "datetime-local" ? 490 : 390, bottom - top);
    const below = bottom - rect.bottom - 8,
      above = rect.top - top - 8;
    const placeBelow = below >= height || below >= above;
    const maxHeight = Math.min(height, Math.max(44, placeBelow ? below : above));
    setPosition({
      width,
      maxHeight,
      left: Math.max(left, Math.min(rect.left, right - width)),
      top: Math.max(
        top,
        Math.min(placeBelow ? rect.bottom + 8 : rect.top - maxHeight - 8, bottom - maxHeight),
      ),
    });
    if (panelRef.current) panelRef.current.dataset.side = placeBelow ? "bottom" : "top";
  }, [type]);

  function close(restoreFocus = false) {
    panelRef.current?.hidePopover();
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }

  function moveFocus(next: string) {
    const day = clampCalendarDay(next, min, max);
    focusDay.current = true;
    setActiveDate(day);
    setYearText(day.slice(0, 4));
  }

  function show() {
    if (disabled || !triggerRef.current) return;
    const selected = parseCalendarDate(value) ? value.slice(0, 10) : "";
    const next = clampCalendarDay(selected || todayCalendarIso(), min, max);
    setDraftDay(selected);
    setDraftTime(value.includes("T") ? value.slice(11) : "00:00");
    moveFocus(next);
    positionPanel();
    panelRef.current?.showPopover();
    setOpen(true);
  }

  function choose(day: string) {
    if (disabled || !isCalendarDayAvailable(day, min, max)) return;
    if (type === "date") {
      onValueChange(day);
      close(true);
      return;
    }
    let time = draftTime;
    const candidate = calendarDateTime(day, time);
    if (
      min?.includes("T") &&
      day === min.slice(0, 10) &&
      !isCalendarValueAvailable(candidate, type, min)
    )
      time = min.slice(11);
    if (
      max?.includes("T") &&
      day === max.slice(0, 10) &&
      !isCalendarValueAvailable(candidate, type, undefined, max)
    )
      time = max.slice(11);
    setDraftDay(day);
    setDraftTime(time);
    moveFocus(day);
  }

  function commit() {
    const next = calendarDateTime(draftDay, draftTime);
    if (disabled || !isCalendarValueAvailable(next, type, min, max)) return;
    onValueChange(next);
    close(true);
  }

  function onDayKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const next = calendarKeyDate(
      event.currentTarget.dataset.day ?? activeDate,
      event.key,
      event.shiftKey,
    );
    if (!next) return;
    event.preventDefault();
    moveFocus(next);
  }

  function onPanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  }

  function onControlBlur(event: FocusEvent<HTMLElement>) {
    const target = event.relatedTarget;
    if (
      target instanceof Node &&
      (panelRef.current?.contains(target) || triggerRef.current === target)
    )
      return;
    close();
    onBlur?.();
  }

  useEffect(() => {
    if (!open || !focusDay.current) return;
    focusDay.current = false;
    panelRef.current
      ?.querySelector<HTMLButtonElement>(`[data-day="${activeDate}"]`)
      ?.focus({ preventScroll: true });
  }, [open, activeDate]);

  useEffect(() => {
    if (disabled) panelRef.current?.hidePopover();
  }, [disabled]);

  useEffect(() => {
    if (!open) return;
    const reposition = (event: Event) => {
      if (
        event.type === "scroll" &&
        event.target instanceof Node &&
        panelRef.current?.contains(event.target)
      )
        return;
      positionPanel();
    };
    const viewport = window.visualViewport;
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    viewport?.addEventListener("resize", reposition);
    viewport?.addEventListener("scroll", reposition);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      viewport?.removeEventListener("resize", reposition);
      viewport?.removeEventListener("scroll", reposition);
    };
  }, [open, positionPanel]);

  return {
    id,
    triggerRef,
    panelRef,
    open,
    position,
    activeDate,
    draftDay,
    draftTime,
    yearText,
    month: calendarMonth(activeDate),
    today: open ? todayCalendarIso() : "",
    selectedDay: type === "datetime-local" ? draftDay : value.slice(0, 10),
    validDraft: isCalendarValueAvailable(calendarDateTime(draftDay, draftTime), type, min, max),
    choose,
    commit,
    close,
    onDayKeyDown,
    onPanelKeyDown,
    onControlBlur,
    toggle: () => (open ? close(true) : show()),
    onTriggerKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        show();
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
    },
    onToggle: (next: boolean) => {
      setOpen(next);
      if (!next) onBlur?.();
    },
    shiftMonth: (offset: number) => moveFocus(addCalendarMonths(activeDate, offset)),
    changeMonth: (month: string) => moveFocus(`${activeDate.slice(0, 4)}-${month}-01`),
    changeYearText: setYearText,
    commitYear: () => {
      const year = Number(yearText);
      if (
        Number.isInteger(year) &&
        year >= 1 &&
        year <= 9999 &&
        year !== Number(activeDate.slice(0, 4))
      )
        moveFocus(`${String(year).padStart(4, "0")}-${activeDate.slice(5, 7)}-01`);
      else setYearText(activeDate.slice(0, 4));
    },
    changeHour: (hour: string) => setDraftTime(`${hour}:${draftTime.slice(3)}`),
    changeMinute: (minute: string) =>
      setDraftTime(`${draftTime.slice(0, 2)}:${minute}${draftTime.slice(5)}`),
    clear: () => {
      if (!disabled) {
        onValueChange("");
        close(true);
      }
    },
  };
}
