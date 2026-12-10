import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EvaluationPolicies } from "./evaluation-policies";
import type { EvaluationsState } from "../hooks/use-evaluations-workspace";
import { gradingWorkspace } from "../../grading/tests/grading-test-data";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/features/platform/hooks/use-unsaved-changes", () => ({
  useUnsavedChanges: () => () => true,
}));

function state(): EvaluationsState {
  const gradingOverview = gradingWorkspace();
  gradingOverview.activePolicy = {
    ...gradingOverview.activePolicy!,
    name: "Regla vigente del colegio",
    minPassingScore: 75,
    versionNumber: 3,
  };
  gradingOverview.policies = [
    {
      ...gradingOverview.activePolicy,
      id: "old",
      name: "Regla anterior",
      versionNumber: 1,
      minPassingScore: 70,
    },
    gradingOverview.activePolicy,
  ];
  return {
    selectedAcademicYearId: "year",
    gradingOverview,
    academicYears: [{ id: "year", code: "2026-2027" }],
    isSubmitting: false,
  } as unknown as EvaluationsState;
}

describe("reglas de calificación comprensibles", () => {
  it("distingue la regla vigente del servidor del historial aunque la lista venga desordenada", () => {
    const html = renderToStaticMarkup(
      createElement(EvaluationPolicies, { state: state(), creating: false }),
    );
    expect(html).toContain("Reglas de calificación vigentes");
    expect(html).toContain("Regla vigente del colegio");
    expect(html).toContain("75 de 100");
    expect(html).toContain("Vigente · versión 3");
    expect(html).toContain("Historial de reglas");
    expect(html).toContain("Regla anterior");
    expect(html).toContain("no decide automáticamente la promoción");
    expect(html).toContain("Nuevas reglas");
    expect(html).not.toContain('href="/settings/policies/new"');
  });
  it("no atribuye vigencia a una versión cuando el servidor no informa regla activa", () => {
    const s = state();
    s.gradingOverview.activePolicy = null;
    const html = renderToStaticMarkup(
      createElement(EvaluationPolicies, { state: s, creating: false }),
    );
    expect(html).toContain("Este año todavía no tiene reglas vigentes");
    expect(html).toContain("Crear reglas de calificación");
    expect(html).not.toContain('href="/settings/policies/new"');
    expect(html).not.toContain("Vigente · versión");
  });
  it("explica la creación y conserva un cálculo de final que debe seleccionarse explícitamente", () => {
    const html = renderToStaticMarkup(
      createElement(EvaluationPolicies, { state: state(), creating: true }),
    );
    expect(html).toContain("Define cómo se calificará este año");
    expect(html).toContain("Código de referencia");
    expect(html).toContain("Versión y revisión administrativa");
    expect(html).toContain("Selecciona el cálculo de la final");
    expect(html).toContain("Guardar reglas de calificación");
    expect(html).toContain('value="70"');
    expect(html).toContain('value="year" selected=""');
    expect(html).toContain('value="4"');
    expect(html).toContain('type="submit"');
    expect(html).toContain("school:bg-school-ink");
  });
});
