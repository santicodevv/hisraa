import { describe, expect, it } from "vitest";
import { resolveWorkingYear, workingYearCookie, type SchoolYearOptionsDto } from "./working-year";

const year = (id: string, code: string, isClosed = false) => ({
  id,
  code,
  startDate: `${code.slice(0, 4)}-08-15`,
  endDate: `${code.slice(5)}-06-30`,
  isClosed,
});
const options: SchoolYearOptionsDto = {
  currentYearId: "y26",
  nextYearId: "y27",
  years: [year("y27", "2027-2028", true), year("y26", "2026-2027"), year("y25", "2025-2026", true)],
};

describe("año de trabajo del portal", () => {
  it("usa el año elegido solo si es del colegio; si no, el año actual", () => {
    expect(resolveWorkingYear(options, "y27").selectedYearId).toBe("y27");
    expect(resolveWorkingYear(options, "otro-colegio").selectedYearId).toBe("y26");
    expect(resolveWorkingYear(options, null).selected?.code).toBe("2026-2027");
    expect(resolveWorkingYear({ ...options, currentYearId: null }, null).selectedYearId).toBe(
      "y27",
    );
    expect(resolveWorkingYear(null, "y26")).toMatchObject({ selectedYearId: null, years: [] });
  });

  it("guarda la preferencia en una cookie del sitio, sin datos de sesión", () => {
    expect(workingYearCookie("a b")).toBe(
      "hisraa_school_year=a%20b; Path=/; Max-Age=31536000; SameSite=Lax",
    );
  });
});
