import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  addCalendarMonths,
  calendarDays,
  calendarIso,
  calendarKeyDate,
  clampCalendarDay,
  formatCalendarValue,
  isCalendarDayAvailable,
  isCalendarValueAvailable,
  parseCalendarDate,
} from "./calendar-date";

describe("calendario local sin desplazamientos horarios", () => {
  it("valida bisiestos, fechas imposibles y años anteriores a100 sin remapearlos", () => {
    expect(parseCalendarDate("1900-02-29")).toBeNull();
    expect(calendarIso(parseCalendarDate("2000-02-29")!)).toBe("2000-02-29");
    expect(calendarIso(parseCalendarDate("0099-12-31")!)).toBe("0099-12-31");
    expect(parseCalendarDate("2026-04-31")).toBeNull();
    expect(parseCalendarDate("0000-01-01")).toBeNull();
    expect(parseCalendarDate("2026-01-01T24:00")).toBeNull();
  });
  it("conserva el día y limita finales de mes al navegar meses y años", () => {
    expect(addCalendarMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addCalendarMonths("2024-02-29", 12)).toBe("2025-02-28");
    expect(addCalendarMonths("2026-12-30", 1)).toBe("2027-01-30");
    expect(addCalendarMonths("0001-01-01", -1)).toBe("0001-01-01");
    expect(addCalendarDays("9999-12-31", 1)).toBe("9999-12-31");
  });
  it("construye seis semanas desde lunes sin fechas fuera del dominio ISO", () => {
    const days = calendarDays("2026-02");
    expect(days).toHaveLength(42);
    expect(days[0]).toBe("2026-01-26");
    expect(days.filter((day) => day?.startsWith("2026-02"))).toHaveLength(28);
    expect(calendarDays("9999-12").filter((day) => day === null).length).toBeGreaterThan(0);
  });
  it("aplica límites inclusivos por día y no deshabilita una fecha por su hora mínima", () => {
    expect(isCalendarDayAvailable("2026-12-03", "2026-12-03T14:30", "2026-12-03T18:30")).toBe(true);
    expect(clampCalendarDay("2026-12-02", "2026-12-03")).toBe("2026-12-03");
    expect(isCalendarDayAvailable("2026-12-04", undefined, "2026-12-03")).toBe(false);
  });
  it("compara datetime local con igual precisión y límites inclusivos", () => {
    expect(
      isCalendarValueAvailable(
        "2026-12-03T12:00",
        "datetime-local",
        "2026-12-03T12:00:00",
        "2026-12-03T12:00",
      ),
    ).toBe(true);
    expect(
      isCalendarValueAvailable(
        "2026-12-03T12:00:00.1",
        "datetime-local",
        "2026-12-03T12:00:00.100",
        "2026-12-03T12:00:00.100",
      ),
    ).toBe(true);
    expect(
      isCalendarValueAvailable(
        "2026-12-03T12:01",
        "datetime-local",
        undefined,
        "2026-12-03T12:00:59",
      ),
    ).toBe(false);
    expect(
      isCalendarValueAvailable("2026-12-03T23:59", "datetime-local", undefined, "2026-12-03"),
    ).toBe(true);
  });
  it("navega semana, mes y año con teclado sin modificar la fecha seleccionada", () => {
    expect(calendarKeyDate("2026-12-03", "Home")).toBe("2026-11-30");
    expect(calendarKeyDate("2026-12-03", "End")).toBe("2026-12-06");
    expect(calendarKeyDate("2026-12-03", "PageDown", true)).toBe("2027-12-03");
    expect(calendarKeyDate("2026-12-03", "ArrowUp")).toBe("2026-11-26");
    expect(calendarKeyDate("2026-12-03", "Tab")).toBeNull();
  });
  it("presenta el día ISO en español sin cambiarlo según la zona del navegador", () => {
    expect(formatCalendarValue("1995-01-01", "date")).toMatch(/01.*1995/);
    expect(formatCalendarValue("2026-12-03T18:45", "datetime-local")).toMatch(/03.*2026.*18:45/);
    expect(formatCalendarValue("", "date")).toBe("");
  });
});
