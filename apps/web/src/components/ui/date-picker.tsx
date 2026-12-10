"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Input } from "./input";
import { Select } from "./select";
import {
  addCalendarMonths,
  calendarDayLabel,
  calendarDays,
  calendarMonth,
  formatCalendarValue,
  isCalendarDayAvailable,
} from "./calendar-date";
import { CALENDAR_MONTHS, CALENDAR_WEEKDAYS, type DatePickerProps } from "./date-picker-types";
import { useDatePicker } from "./hooks/use-date-picker";
import styles from "./date-picker.module.css";

export type { DatePickerProps } from "./date-picker-types";

const monthOptions = CALENDAR_MONTHS.map((label, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label,
}));
const hourOptions = Array.from({ length: 24 }, (_, i) => ({
  value: String(i).padStart(2, "0"),
  label: String(i).padStart(2, "0"),
}));
const minuteOptions = Array.from({ length: 60 }, (_, i) => ({
  value: String(i).padStart(2, "0"),
  label: String(i).padStart(2, "0"),
}));

export function DatePicker(props: DatePickerProps) {
  const {
    value,
    name,
    id,
    autoFocus,
    min,
    max,
    disabled = false,
    required = false,
    type = "date",
    allowClear = true,
    placeholder = type === "date" ? "Selecciona una fecha" : "Selecciona fecha y hora",
    className,
    "aria-label": label,
    "aria-invalid": invalid,
    "aria-describedby": describedBy,
  } = props;
  const {
    id: panelId,
    triggerRef,
    panelRef,
    open,
    position,
    activeDate,
    draftDay,
    draftTime,
    yearText,
    month,
    today,
    selectedDay,
    validDraft,
    choose,
    commit,
    onDayKeyDown,
    onPanelKeyDown,
    onControlBlur,
    toggle,
    onTriggerKeyDown,
    onToggle,
    shiftMonth,
    changeMonth,
    changeYearText,
    commitYear,
    changeHour,
    changeMinute,
    clear,
  } = useDatePicker(props);
  const days = calendarDays(month);
  const monthLabel = `${CALENDAR_MONTHS[Number(month.slice(5)) - 1]} de ${Number(month.slice(0, 4))}`;
  return (
    <>
      {name && <input type="hidden" name={name} value={value} disabled={disabled} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        name={name}
        autoFocus={autoFocus}
        data-ui="date-picker"
        role="combobox"
        aria-required={required || undefined}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={toggle}
        onKeyDown={onTriggerKeyDown}
        onBlur={onControlBlur}
        className={cn(styles.trigger, className)}
      >
        <CalendarDays aria-hidden="true" />
        <span data-placeholder={!value || undefined}>
          {formatCalendarValue(value, type) || placeholder}
        </span>
      </button>
      <div
        ref={panelRef}
        id={panelId}
        popover="auto"
        role="dialog"
        aria-label={`Elegir ${label.toLocaleLowerCase("es")}`}
        aria-hidden={!open}
        inert={!open}
        style={position}
        className={styles.panel}
        onToggle={(event) => onToggle(event.newState === "open")}
        onKeyDown={onPanelKeyDown}
        onBlur={onControlBlur}
      >
        <header className={styles.header}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Mes anterior"
            disabled={
              disabled ||
              calendarMonth(addCalendarMonths(activeDate, -1)) === month ||
              (Boolean(min) && calendarMonth(addCalendarMonths(activeDate, -1)) < min!.slice(0, 7))
            }
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <Select
            aria-label="Mes"
            className={styles.month}
            options={monthOptions}
            value={month.slice(5)}
            onValueChange={changeMonth}
            disabled={disabled}
          />
          <Input
            type="number"
            aria-label="Año"
            min={1}
            max={9999}
            inputMode="numeric"
            value={yearText}
            onChange={(event) => changeYearText(event.target.value)}
            onBlur={commitYear}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitYear();
              }
            }}
            disabled={disabled}
            className={styles.year}
          />
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Mes siguiente"
            disabled={
              disabled ||
              calendarMonth(addCalendarMonths(activeDate, 1)) === month ||
              (Boolean(max) && calendarMonth(addCalendarMonths(activeDate, 1)) > max!.slice(0, 7))
            }
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </header>
        <p className="sr-only" role="status" aria-live="polite">
          {monthLabel}
        </p>
        <div role="grid" aria-label={monthLabel} className={styles.calendar}>
          <div role="row" className={styles.week}>
            {CALENDAR_WEEKDAYS.map(([short, full]) => (
              <span role="columnheader" aria-label={full} key={full} className={styles.weekday}>
                {short}
              </span>
            ))}
          </div>
          {Array.from({ length: 6 }, (_, week) => (
            <div role="row" key={week} className={styles.week}>
              {days.slice(week * 7, week * 7 + 7).map((day, index) => (
                <div
                  role="gridcell"
                  aria-selected={day === selectedDay}
                  key={day ?? `blank-${index}`}
                >
                  {day && (
                    <button
                      type="button"
                      data-day={day}
                      data-outside={calendarMonth(day) !== month || undefined}
                      data-selected={day === selectedDay || undefined}
                      aria-label={calendarDayLabel(day)}
                      aria-current={day === today ? "date" : undefined}
                      disabled={disabled || !isCalendarDayAvailable(day, min, max)}
                      tabIndex={day === activeDate ? 0 : -1}
                      className={styles.day}
                      onKeyDown={onDayKeyDown}
                      onClick={() => choose(day)}
                    >
                      {Number(day.slice(8))}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
        {type === "datetime-local" && (
          <div className={styles.time}>
            <span>Hora</span>
            <Select
              aria-label="Hora"
              options={hourOptions}
              value={draftTime.slice(0, 2)}
              onValueChange={changeHour}
              className={styles.timePart}
              disabled={disabled}
            />
            <span aria-hidden="true">:</span>
            <Select
              aria-label="Minutos"
              options={minuteOptions}
              value={draftTime.slice(3, 5)}
              onValueChange={changeMinute}
              className={styles.timePart}
              disabled={disabled}
              searchable
              searchPlaceholder="Buscar minuto…"
            />
          </div>
        )}
        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.textButton}
            disabled={disabled || !today || !isCalendarDayAvailable(today, min, max)}
            onClick={() => choose(today)}
          >
            Hoy
          </button>
          {allowClear && !required && value && (
            <button type="button" className={styles.textButton} onClick={clear} disabled={disabled}>
              Limpiar
            </button>
          )}
          {type === "datetime-local" && (
            <Button type="button" size="sm" disabled={disabled || !validDraft} onClick={commit}>
              Aplicar
            </Button>
          )}
        </footer>
        {type === "datetime-local" && draftDay && !validDraft && (
          <p className={styles.hint} role="status">
            Elige una hora dentro del intervalo permitido.
          </p>
        )}
      </div>
    </>
  );
}
