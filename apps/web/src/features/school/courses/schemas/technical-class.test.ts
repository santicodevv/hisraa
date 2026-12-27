import { describe, expect, it } from "vitest";
import {
  filterTechnicalClasses,
  technicalAttendanceCourse,
  technicalClassHref,
  technicalClassTitle,
  technicalSectionsLabel,
} from "./technical-class";
import { technicalClass } from "../tests/technical-class-test-data";

describe("clases técnicas", () => {
  it("se nombran por técnica y grado y enlazan a su propia ruta", () => {
    expect(technicalClassTitle(technicalClass())).toBe("Informática 4.º");
    expect(technicalClassHref("t9")).toBe("/academic/courses/technical/t9");
  });
  it("nombra sus secciones en español", () => {
    expect(technicalSectionsLabel([])).toBe("");
    expect(technicalSectionsLabel(["A"])).toBe("Sección A");
    expect(technicalSectionsLabel(["A", "C"])).toBe("Secciones A y C");
    expect(technicalSectionsLabel(["A", "B", "C"])).toBe("Secciones A, B y C");
  });
  it("se buscan por módulo o técnica, sin acentos", () => {
    const items = [
      technicalClass(),
      technicalClass({ subjectName: "Costos", technicalTrackName: "Contabilidad" }),
    ];
    expect(filterTechnicalClasses(items, "informatica")).toHaveLength(1);
    expect(filterTechnicalClasses(items, "costos")).toHaveLength(1);
    expect(filterTechnicalClasses(items, "")).toHaveLength(2);
  });
  it("pasan asistencia sin sección: la asignación identifica la clase", () => {
    expect(technicalAttendanceCourse(technicalClass())).toMatchObject({
      teacherAssignmentId: "t9",
      sectionId: null,
      sectionLabel: "Informática 4.º",
    });
  });
});
