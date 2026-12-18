import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ReinscriptionPendingExams } from "./reinscription-pending-exams";
import { carried, row } from "../schemas/reinscription-schemas.test";
import {
  filterPendingExamRows,
  listPendingExamRows,
  paginateReinscriptionRows,
  type ReinscriptionRowDto,
} from "../schemas/reinscription-schemas";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";

function debtor(name: string, status: "Pending" | "Passed" | "Failed" = "Pending") {
  const enrollmentId = randomUUID();
  return row({
    sourceEnrollmentId: enrollmentId,
    studentFullName: name,
    carriedSubjects: [
      carried({
        sourceEnrollmentId: enrollmentId,
        status,
        examScore: status === "Pending" ? null : 65,
      }),
    ],
  });
}

function state(
  rows: ReinscriptionRowDto[],
  over: Partial<ReinscriptionsWorkspaceState> = {},
): ReinscriptionsWorkspaceState {
  const pendingRows = listPendingExamRows(rows);
  const filtered = filterPendingExamRows(rows, { status: "all", query: "" });
  return {
    overview: { minPassingScore: 70 },
    pendingRows,
    pendingFiltered: filtered,
    pendingPaged: paginateReinscriptionRows(filtered, 1),
    pendingFilter: "all",
    pendingQuery: "",
    pendingDrafts: {},
    canManage: true,
    isPending: false,
    setPendingFilter: vi.fn(),
    setPendingQuery: vi.fn(),
    setPendingPage: vi.fn(),
    updatePendingDraft: vi.fn(),
    savePendingScore: vi.fn(),
    ...over,
  } as unknown as ReinscriptionsWorkspaceState;
}

const render = (s: ReinscriptionsWorkspaceState) =>
  renderToStaticMarkup(createElement(ReinscriptionPendingExams, { state: s }));

describe("vista de asignaturas pendientes", () => {
  it("explica el estado vacío cuando nadie debe asignaturas", () => {
    const markup = render(state([row()]));
    expect(markup).toContain("Ningún estudiante debe asignaturas");
    expect(markup).not.toContain("Buscar por nombre");
  });

  it("lista tarjetas con origen, ayuda, chip y guardar por asignatura", () => {
    const markup = render(state([debtor("Ana Pérez"), debtor("Luis Gómez", "Failed")]));
    expect(markup).toContain("Ana Pérez");
    expect(markup).toContain("de 3.º de Secundaria (2024-2025)");
    expect(markup).toContain("El examen salda la asignatura que debe del año anterior.");
    expect(markup).toContain("Se aprueba con 70.");
    expect(markup).toContain("Pendiente");
    expect(markup).toContain("Reprobada — repite el grado");
    expect(markup).toContain("Guardar examen de Física");
    expect(markup).toContain("Buscar por nombre o código");
  });

  it("queda en solo lectura sin permiso de gestión", () => {
    const markup = render(state([debtor("Ana Pérez", "Passed")], { canManage: false }));
    expect(markup).toContain("Examen: 65.0");
    expect(markup).toContain("Aprobada");
    expect(markup).not.toContain("Guardar examen");
    expect(markup).not.toContain("Nota del examen");
  });

  it("pagina de 10 en 10", () => {
    const rows = Array.from({ length: 12 }, (_, i) => debtor(`Estudiante ${i}`));
    const markup = render(state(rows));
    expect(markup).toContain("Estudiante 0");
    expect(markup).toContain("Estudiante 9");
    expect(markup).not.toContain("Estudiante 10");
    expect(markup).toContain("Mostrando 1–10 de 12 estudiantes");
    expect(markup).toContain('aria-label="Página 2"');
  });

  it("avisa cuando el filtro no coincide", () => {
    const rows = [debtor("Ana Pérez")];
    const markup = render(
      state(rows, { pendingFiltered: [], pendingPaged: paginateReinscriptionRows([], 1) }),
    );
    expect(markup).toContain("Sin estudiantes coincidentes");
  });
});
