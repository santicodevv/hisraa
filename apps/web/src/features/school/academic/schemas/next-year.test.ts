import { describe, expect, it } from "vitest";
import type { AcademicYearDto } from "@/lib/api/types";
import { planNextYear, suggestNextYearCode } from "./next-year";

const year = (code: string, start: string, end: string, sectionsCount = 0): AcademicYearDto => ({
  id: code,
  code,
  name: `Año Escolar ${code}`,
  startDate: start,
  endDate: end,
  isClosed: false,
  sectionsCount,
  createdAtUtc: "2026-01-01T00:00:00Z",
});

describe("preparar el año siguiente", () => {
  it("sugiere el código siguiente igual que el servidor", () => {
    expect(suggestNextYearCode("2026-2027")).toBe("2027-2028");
    expect(suggestNextYearCode(" Año A ")).toBe("Año A-SIG");
  });

  it("sin año siguiente propone crearlo un año después con los cursos del actual", () => {
    const current = year("2026-2027", "2026-08-24", "2027-06-25", 6);
    expect(planNextYear(current, [current])).toEqual({
      existing: null,
      code: "2027-2028",
      startDate: "2027-08-24",
      endDate: "2028-06-25",
      sourceSections: 6,
    });
  });

  it("si el año siguiente ya existe solo completa sus cursos", () => {
    const previous = year("2025-2026", "2025-08-25", "2026-06-26");
    const current = year("2026-2027", "2026-08-24", "2027-06-25", 3);
    const next = year("2027-2028", "2027-08-16", "2028-06-20");
    const later = year("2028-2029", "2028-08-14", "2029-06-20");
    const plan = planNextYear(current, [later, next, current, previous]);
    expect(plan.existing?.id).toBe(next.id);
    expect(plan).toMatchObject({ code: "2027-2028", startDate: "2027-08-16" });
  });

  it("ajusta el 29 de febrero cuando el año siguiente no es bisiesto", () => {
    const leap = year("2027-2028", "2027-08-20", "2028-02-29");
    expect(planNextYear(leap, [leap]).endDate).toBe("2029-02-28");
  });
});
