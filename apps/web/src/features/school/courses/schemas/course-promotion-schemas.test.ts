import { describe, expect, it } from "vitest";
import {
  buildPromotionRequest,
  canSeePromotionTab,
  describeSuggestionReason,
  filterPromotionRows,
  isAwaitingGrades,
  paginatePromotionRows,
  promotionOptions,
  promotionSummary,
  resolvePromotionRow,
  type PromotionRowDto,
} from "./course-promotion-schemas";
import { courseTabsFor } from "./course-schemas";

function row(over: Partial<PromotionRowDto> = {}): PromotionRowDto {
  return {
    enrollmentId: "e1",
    studentId: "s1",
    studentCode: "A-1",
    fullName: "Ana Pérez",
    suggestedResult: "Repeats",
    suggestionReason: null,
    failedSubjects: [],
    decision: null,
    ...over,
  };
}
const all = ["Promoted", "PromotedWithPending", "SpecialEvaluation", "Repeats"] as const;

describe("promoción del curso", () => {
  it("oculta las opciones desactivadas por el colegio", () => {
    expect(
      promotionOptions({ allowPendingSubjects: true, useSpecialEvaluation: true }).map(
        (item) => item.value,
      ),
    ).toEqual([...all]);
    expect(
      promotionOptions({ allowPendingSubjects: false, useSpecialEvaluation: false }).map(
        (item) => item.value,
      ),
    ).toEqual(["Promoted", "Repeats"]);
  });

  it("explica la sugerencia en español", () => {
    const technical = row({
      suggestionReason: "TechnicalSubjectFailed",
      failedSubjects: [
        {
          subjectId: "m",
          name: "Electricidad",
          isTechnical: true,
          finalScore: 40,
          recoveryStatus: "Failed",
        },
        {
          subjectId: "n",
          name: "Lengua",
          isTechnical: false,
          finalScore: 50,
          recoveryStatus: "Failed",
        },
      ],
    });
    expect(describeSuggestionReason(technical)).toBe("Reprobó materia técnica: Electricidad");
    expect(describeSuggestionReason(row({ suggestionReason: "TooManyFailedSubjects" }))).toContain(
      "más materias",
    );
    expect(describeSuggestionReason(row())).toBeNull();
  });

  it("bloquea la decisión mientras faltan notas o recuperaciones", () => {
    expect(isAwaitingGrades(row({ suggestedResult: "Incomplete" }))).toBe(true);
    expect(isAwaitingGrades(row({ suggestedResult: "PendingRecovery" }))).toBe(true);
    expect(isAwaitingGrades(row({ suggestedResult: "Promoted" }))).toBe(false);
  });

  it("resuelve borrador, decisión guardada y sugerencia", () => {
    const suggested = resolvePromotionRow(row(), undefined, all);
    expect(suggested).toMatchObject({ result: "Repeats", dirty: false });
    const edited = resolvePromotionRow(row(), { result: "Promoted", note: " ok " }, all);
    expect(edited).toMatchObject({ result: "Promoted", dirty: true });
    const decided = row({
      decision: { result: "Promoted", note: "ok", decidedByName: "Prof", decidedAt: "2026-06-30" },
    });
    expect(resolvePromotionRow(decided, undefined, all)).toMatchObject({
      result: "Promoted",
      note: "ok",
      dirty: false,
    });
    expect(resolvePromotionRow(decided, { note: "ok " }, all).dirty).toBe(false);
    expect(resolvePromotionRow(decided, { result: "Repeats" }, all).dirty).toBe(true);
    // Una sugerencia desactivada no se preselecciona.
    expect(
      resolvePromotionRow(row({ suggestedResult: "SpecialEvaluation" }), undefined, ["Promoted"])
        .result,
    ).toBeNull();
  });

  it("arma la solicitud sin TenantId y valida la nota", () => {
    expect(buildPromotionRequest({ result: null, note: "", dirty: true }).ok).toBe(false);
    expect(
      buildPromotionRequest({ result: "Promoted", note: "x".repeat(501), dirty: true }).ok,
    ).toBe(false);
    expect(buildPromotionRequest({ result: "Repeats", note: " nota ", dirty: true })).toEqual({
      ok: true,
      request: { result: "Repeats", note: "nota" },
    });
  });

  it("filtra, resume y pagina de 10 en 10", () => {
    const rows = Array.from({ length: 23 }, (_, index) =>
      row({
        enrollmentId: `e${index}`,
        fullName: `Estudiante ${index}`,
        studentCode: `C-${index}`,
      }),
    );
    expect(filterPromotionRows(rows, "estudiante 2")).toHaveLength(4);
    expect(filterPromotionRows(rows, "C-7")).toHaveLength(1);
    expect(paginatePromotionRows(rows, 1).items).toHaveLength(10);
    expect(paginatePromotionRows(rows, 3)).toMatchObject({ pages: 3, total: 23 });
    expect(paginatePromotionRows(rows, 3).items).toHaveLength(3);
    expect(
      promotionSummary([
        row({ suggestedResult: "Incomplete" }),
        row({
          decision: {
            result: "Promoted",
            note: null,
            decidedByName: "P",
            decidedAt: "x",
          },
        }),
      ]),
    ).toEqual({ total: 2, decided: 1, awaiting: 1 });
  });

  it("muestra la pestaña solo al encargado o a quien administra estudiantes", () => {
    expect(canSeePromotionTab({ isLeader: true }, false)).toBe(true);
    expect(canSeePromotionTab({ isLeader: false }, true)).toBe(true);
    expect(canSeePromotionTab({ isLeader: false }, false)).toBe(false);
    expect(courseTabsFor(true, true, false).map((tab) => tab.value)).not.toContain("promotion");
    expect(courseTabsFor(true, true, true).map((tab) => tab.value)).toContain("promotion");
  });
});
