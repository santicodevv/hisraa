import type { ComponentProps } from "react";

export type DatePickerType = "date" | "datetime-local";

export interface DatePickerProps extends Pick<
  ComponentProps<"button">,
  "id" | "name" | "ref" | "autoFocus" | "aria-invalid" | "aria-describedby"
> {
  value: string;
  onValueChange: (value: string) => void;
  onBlur?: () => void;
  "aria-label": string;
  type?: DatePickerType;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  allowClear?: boolean;
  placeholder?: string;
  className?: string;
}

export const CALENDAR_MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export const CALENDAR_WEEKDAYS = [
  ["L", "Lunes"],
  ["M", "Martes"],
  ["X", "Miércoles"],
  ["J", "Jueves"],
  ["V", "Viernes"],
  ["S", "Sábado"],
  ["D", "Domingo"],
] as const;
