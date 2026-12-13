import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildCoursePlacementRequest,
  isStalePlacementProblem,
  localizePlacementProblem,
  placementShiftLabel,
  placementStudentsLabel,
} from "./placement-schemas";

describe("esquemas de ubicación en cursos", () => {
  it("construye una petición por curso sin datos de institución", () => {
    const year = randomUUID();
    const section = randomUUID();
    const students = [randomUUID(), randomUUID()];
    const request = buildCoursePlacementRequest(year, section, students);
    expect(request.items).toEqual(students.map((studentId) => ({ studentId, sectionId: section })));
    expect(request).not.toHaveProperty("tenantId");
  });

  it("traduce los errores del backend y detecta estado desactualizado", () => {
    const problem = { title: "Enrollment.SectionCapacityExceeded", status: 409 };
    expect(localizePlacementProblem(problem).detail).toContain("cupos");
    expect(isStalePlacementProblem(problem)).toBe(true);
    expect(isStalePlacementProblem({ title: "AcademicYear.Closed", status: 409 })).toBe(false);
  });

  it("etiqueta jornadas y cantidades en español", () => {
    expect(placementShiftLabel("Morning")).toBe("Matutina");
    expect(placementStudentsLabel(1)).toBe("1 estudiante");
    expect(placementStudentsLabel(3)).toBe("3 estudiantes");
  });
});
