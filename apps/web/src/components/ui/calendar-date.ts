import type { DatePickerType } from "./date-picker-types";

export function parseCalendarDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/.exec(
    value,
  );
  if (!match) return null;
  const year = Number(match[1]),
    month = Number(match[2]),
    day = Number(match[3]);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  if (
    year < 1 ||
    year > 9999 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    (match[4] !== undefined &&
      (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] ?? 0) > 59))
  )
    return null;
  return date;
}

export function calendarIso(date: Date) {
  return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function todayCalendarIso(now = new Date()) {
  return `${String(now.getFullYear()).padStart(4, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function calendarMonth(value: string) {
  return value.slice(0, 7);
}

export function addCalendarDays(value: string, days: number) {
  const date = parseCalendarDate(value)!;
  date.setUTCDate(date.getUTCDate() + days);
  return date.getUTCFullYear() < 1
    ? "0001-01-01"
    : date.getUTCFullYear() > 9999
      ? "9999-12-31"
      : calendarIso(date);
}

export function addCalendarMonths(value: string, months: number) {
  const date = parseCalendarDate(value)!;
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  if (date.getUTCFullYear() < 1) return "0001-01-01";
  if (date.getUTCFullYear() > 9999) return "9999-12-31";
  const end = new Date(date);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(day, end.getUTCDate()));
  return calendarIso(date);
}

export function clampCalendarDay(value: string, min?: string, max?: string) {
  const lower = min && parseCalendarDate(min) ? min.slice(0, 10) : "0001-01-01";
  const upper = max && parseCalendarDate(max) ? max.slice(0, 10) : "9999-12-31";
  return value < lower ? lower : value > upper ? upper : value;
}

export function isCalendarDayAvailable(value: string, min?: string, max?: string) {
  return Boolean(parseCalendarDate(value)) && clampCalendarDay(value, min, max) === value;
}

export function calendarDays(month: string) {
  const first = `${month}-01`;
  const weekday = (parseCalendarDate(first)!.getUTCDay() + 6) % 7;
  // Los extremos del calendario se representan como celdas vacías, sin salir del rango ISO.
  const start = parseCalendarDate(first)!;
  start.setUTCDate(start.getUTCDate() - weekday);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    return date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999 ? null : calendarIso(date);
  });
}

export function calendarKeyDate(value: string, key: string, shift = false) {
  if (key === "ArrowLeft") return addCalendarDays(value, -1);
  if (key === "ArrowRight") return addCalendarDays(value, 1);
  if (key === "ArrowUp") return addCalendarDays(value, -7);
  if (key === "ArrowDown") return addCalendarDays(value, 7);
  if (key === "PageUp") return addCalendarMonths(value, shift ? -12 : -1);
  if (key === "PageDown") return addCalendarMonths(value, shift ? 12 : 1);
  const weekday = (parseCalendarDate(value)!.getUTCDay() + 6) % 7;
  if (key === "Home") return addCalendarDays(value, -weekday);
  if (key === "End") return addCalendarDays(value, 6 - weekday);
  return null;
}

export function calendarDateTime(day: string, time: string) {
  return `${day}T${time}`;
}

function calendarDateTimeKey(value: string) {
  const [day, time = "00:00"] = value.split("T");
  const [hour, minute, seconds = "00"] = time.split(":");
  const [second, fraction = ""] = seconds.split(".");
  return `${day}T${hour}:${minute}:${second}.${fraction.padEnd(3, "0")}`;
}

export function isCalendarValueAvailable(
  value: string,
  type: DatePickerType,
  min?: string,
  max?: string,
) {
  if (!parseCalendarDate(value) || !isCalendarDayAvailable(value.slice(0, 10), min, max))
    return false;
  if (type === "date") return /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!value.includes("T")) return false;
  const lower = min && parseCalendarDate(min) ? (min.includes("T") ? min : `${min}T00:00`) : null;
  const upper =
    max && parseCalendarDate(max) ? (max.includes("T") ? max : `${max}T23:59:59.999`) : null;
  const key = calendarDateTimeKey(value);
  return (
    (!lower || key >= calendarDateTimeKey(lower)) && (!upper || key <= calendarDateTimeKey(upper))
  );
}

export function formatCalendarValue(value: string, type: DatePickerType) {
  const date = parseCalendarDate(value);
  if (!date) return "";
  const label = new Intl.DateTimeFormat("es-DO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
  return type === "datetime-local" && value.includes("T")
    ? `${label} · ${value.slice(11, 16)}`
    : label;
}

export function calendarDayLabel(value: string) {
  return new Intl.DateTimeFormat("es-DO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseCalendarDate(value)!);
}
