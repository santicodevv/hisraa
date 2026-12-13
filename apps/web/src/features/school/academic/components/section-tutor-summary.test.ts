import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SectionTutorSummary } from "./section-tutor-summary";
const tutor = {
  id: "tutor",
  sectionId: "section",
  tutorMembershipId: "teacher",
  tutorDisplayName: "Docente persistido",
  tutorEmail: "teacher@example.test",
};
function html(
  entry: Parameters<typeof SectionTutorSummary>[0]["entry"],
  canManage = true,
  disabled = false,
) {
  return renderToStaticMarkup(
    createElement(SectionTutorSummary, {
      entry,
      canManage,
      disabled,
      sectionLabel: "Primero A",
      onManage: vi.fn(),
    }),
  );
}
describe("tutor en listado de secciones", () => {
  it("muestra nombre guardado y lápiz accesible en lugar de botón genérico", () => {
    const result = html({ status: "ready", tutor });
    expect(result).toContain("Docente persistido");
    expect(result).toContain('aria-label="Cambiar docente tutor de Primero A"');
    expect(result).not.toContain("Asignar tutor");
  });
  it("sólo ofrece asignar tras respuesta exitosa sin tutor", () => {
    expect(html({ status: "ready", tutor: null })).toContain("Asignar tutor");
    for (const entry of [
      undefined,
      { status: "loading" as const, tutor: null },
      { status: "error" as const, tutor: null },
    ]) {
      expect(html(entry)).not.toContain("Sin tutor asignado");
      expect(html(entry)).not.toContain("Asignar tutor");
    }
  });
  it("lectura mantiene nombre sin lápiz y año cerrado bloquea modificación", () => {
    expect(html({ status: "ready", tutor }, false)).toContain("Docente persistido");
    expect(html({ status: "ready", tutor }, false)).not.toContain("Cambiar docente tutor");
    expect(html({ status: "ready", tutor }, true, true)).toContain('disabled=""');
  });
});
import { AcademicGradesDirectory } from "./academic-grades-directory";
import type { AcademicState } from "../hooks/use-academic-workspace";
it("usa el cierre del año propio de la sección para bloquear el lápiz", () => {
  const section = {
    id: "section",
    code: "A",
    gradeLevelName: "Primero",
    academicYearId: "closed",
    academicYearCode: "2025",
    shift: "Morning",
    capacity: 20,
  };
  const state = {
    overview: {
      gradeLevels: [],
      academicYears: [{ id: "closed", code: "2025", isClosed: true }],
      sections: [],
    },
    filteredSections: [section],
    selectedAcademicYearId: "all",
    selectedGradeLevelId: "",
    gradeFilterId: "all",
    activeAcademicYear: null,
    isPending: false,
    deletion: { isDeleting: false, request: () => undefined },
  } as unknown as AcademicState;
  const result = renderToStaticMarkup(
    createElement(AcademicGradesDirectory, {
      state,
      canManage: true,
      onManageTutor: vi.fn(),
      tutors: { section: { status: "ready", tutor } },
    }),
  );
  expect(result).toMatch(/disabled=""[^>]*aria-label="Cambiar docente tutor de Primero A"/);
});
