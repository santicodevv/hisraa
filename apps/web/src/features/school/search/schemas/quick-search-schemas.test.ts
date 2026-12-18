import { describe, expect, it } from "vitest";
import {
  buildQuickSearchShortcuts,
  filterQuickSearchShortcuts,
  getStudentInitials,
  studentQuickSearchHref,
} from "./quick-search-schemas";

describe("búsqueda rápida escolar (Cmd+K)", () => {
  it("filtra accesos directos exigiendo permiso y módulo habilitado", () => {
    const shortcuts = buildQuickSearchShortcuts(
      ["institution.students.read", "institution.attendance.read"],
      ["students"],
    );
    expect(shortcuts.map((item) => item.id)).toEqual(["students"]);
  });

  it("incluye asistencia y notas solo si también puede leer cursos", () => {
    const shortcuts = buildQuickSearchShortcuts(
      [
        "institution.students.read",
        "institution.academic.courses.read",
        "institution.attendance.read",
        "institution.grading.read",
      ],
      ["students", "academic", "attendance", "grading"],
    );
    expect(shortcuts.map((item) => item.id)).toEqual([
      "students",
      "courses",
      "attendance",
      "grading",
    ]);
  });

  it("busca accesos directos ignorando tildes y mayúsculas", () => {
    const shortcuts = buildQuickSearchShortcuts(
      ["institution.academic.years.read", "institution.academic.courses.read"],
      ["academic"],
    );
    expect(filterQuickSearchShortcuts(shortcuts, "AÑOS").map((item) => item.id)).toEqual(["years"]);
    expect(filterQuickSearchShortcuts(shortcuts, "matrículas").map((item) => item.id)).toEqual([
      "courses",
    ]);
  });

  it("genera iniciales y ruta segura al expediente del estudiante", () => {
    expect(getStudentInitials("Camila Almonte Santana")).toBe("CA");
    expect(studentQuickSearchHref("abc-123")).toBe("/students/abc-123?returnTo=%2F");
  });
});
