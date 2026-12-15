import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ReinscriptionRecoveryPanel } from "./reinscription-recovery-panel";
import { row, subject } from "../schemas/reinscription-schemas.test";
import type { ReinscriptionsWorkspaceState } from "../hooks/use-reinscriptions-workspace";

function state(over: Partial<ReinscriptionsWorkspaceState> = {}): ReinscriptionsWorkspaceState {
  const recoveryRow = row({
    computedResult: "PendingRecovery",
    status: "Reinscribed",
    subjects: [
      subject({ subjectName: "Matemática", recoveryStatus: "PendingCompletive" }),
      subject({
        subjectName: "Lengua",
        completiveScore: 60,
        recoveryStatus: "PendingExtraordinary",
        recoveryScore: 57.5,
        isTechnical: false,
      }),
    ],
  });
  return {
    overview: {
      sourceAcademicYearId: randomUUID(),
      targetAcademicYearId: randomUUID(),
      minPassingScore: 70,
      rule: {
        allowPendingSubjects: true,
        maxPendingSubjects: 2,
        useSpecialEvaluation: false,
        technicalFailureRepeats: false,
        isDefault: true,
      },
      rows: [recoveryRow],
    },
    recoveryRow,
    recoveryDrafts: {},
    sourceYearId: randomUUID(),
    canManage: true,
    isPending: false,
    formProblem: null,
    closeRecovery: vi.fn(),
    updateRecoveryDraft: vi.fn(),
    saveRecovery: vi.fn(),
    ...over,
  } as unknown as ReinscriptionsWorkspaceState;
}

describe("panel de recuperación", () => {
  it("lista materias, fórmulas, estados y aviso de reinscrito", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionRecoveryPanel, { state: state() }),
    );
    expect(markup).toContain("Recuperación");
    expect(markup).toContain("Matemática");
    expect(markup).toContain("Completiva pendiente");
    expect(markup).toContain("Extraordinaria pendiente");
    expect(markup).toContain("Se aprueba con 70.");
    expect(markup).toContain("57.5");
    expect(markup).toContain("se actualizan");
    expect(markup).toContain("Guardar");
  });

  it("habilita la extraordinaria solo donde corresponde", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionRecoveryPanel, { state: state() }),
    );
    const inputs = markup.match(/<input[^>]*>/g) ?? [];
    expect(inputs).toHaveLength(4);
    const disabled = inputs.map((input) => input.includes('disabled=""'));
    expect(disabled).toEqual([false, true, false, false]);
  });

  it("queda en solo lectura sin permiso de gestión", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionRecoveryPanel, { state: state({ canManage: false }) }),
    );
    expect(markup).toContain("Solo lectura");
    const inputs = markup.match(/<input[^>]*>/g) ?? [];
    expect(inputs.every((input) => input.includes('disabled=""'))).toBe(true);
    expect(markup).not.toContain(">Guardar<");
  });

  it("no renderiza sin fila de recuperación", () => {
    const markup = renderToStaticMarkup(
      createElement(ReinscriptionRecoveryPanel, { state: state({ recoveryRow: null }) }),
    );
    expect(markup).toBe("");
  });
});
