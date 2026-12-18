import { describe, expect, it } from "vitest";
import {
  gradeOutcome,
  gradeRowState,
  gradingPeriod,
  matchesGradingFilter,
  summarizeGradeRows,
  matchesGradingQuery,
  projectGradeDrafts,
} from "./grading-view";
import { gradeRow } from "../tests/grading-test-data";
describe("captura de calificaciones por carga y período", () => {
  it("limita captura a P1–P4 y nunca expone FINAL como período editable", () => {
    expect(gradingPeriod("FINAL")).toBe("P1");
    expect(gradingPeriod("P4")).toBe("P4");
  });
  it("busca términos por nombre/código ignorando tildes y espacios", () => {
    expect(matchesGradingQuery("Ángel Pérez QA-1", "  ANGEL   qa-1 ")).toBe(true);
    expect(matchesGradingQuery("Ángel Pérez QA-1", "María")).toBe(false);
  });
  it("conserva cero como nota y no convierte notas faltantes a cero", () => {
    const rows = projectGradeDrafts([gradeRow()], {});
    expect(rows[0]).toMatchObject({ scoreInput: "", isDirty: false });
    expect(projectGradeDrafts([gradeRow()], { "enrollment-1": "0" })[0]).toMatchObject({
      scoreInput: "0",
      isDirty: true,
    });
    expect(
      projectGradeDrafts([{ ...gradeRow(), numericScore: 80 }], { "enrollment-1": "80.00" })[0]
        .isDirty,
    ).toBe(false);
  });
  it("ignora borradores de filas publicadas o fuera de la carga autorizada", () => {
    for (const protection of [{ isLocked: true }, { ownershipBlocked: true }])
      expect(
        projectGradeDrafts([{ ...gradeRow(), numericScore: 75, ...protection }], {
          "enrollment-1": "99",
        })[0],
      ).toMatchObject({ scoreInput: "75", isDirty: false });
  });
  it("clasifica el estado de cada fila y su resultado frente a la mínima", () => {
    const [empty] = projectGradeDrafts([gradeRow()], {});
    expect(gradeRowState(empty)).toBe("empty");
    expect(gradeRowState(projectGradeDrafts([gradeRow()], { "enrollment-1": "120" })[0])).toBe(
      "invalid",
    );
    expect(gradeRowState(projectGradeDrafts([gradeRow()], { "enrollment-1": "65" })[0])).toBe(
      "dirty",
    );
    expect(gradeRowState({ ...empty, numericScore: 80, isLocked: true })).toBe("published");
    expect(gradeOutcome("70", 70)).toBe("pass");
    expect(gradeOutcome("69.99", 70)).toBe("fail");
    expect(gradeOutcome("", 70)).toBeNull();
  });
  it("filtra por nota guardada para que la fila no desaparezca al escribir", () => {
    const rows = projectGradeDrafts(
      [gradeRow(1), { ...gradeRow(2), numericScore: 60 }, { ...gradeRow(3), numericScore: 90 }],
      { "enrollment-1": "50" },
    );
    expect(rows.filter((row) => matchesGradingFilter(row, "pending", 70))).toHaveLength(1);
    expect(rows.filter((row) => matchesGradingFilter(row, "failing", 70))).toHaveLength(1);
    expect(summarizeGradeRows(rows, 70)).toMatchObject({
      total: 3,
      graded: 2,
      average: 75,
      counts: { all: 3, pending: 1, dirty: 1, failing: 1 },
    });
  });
});
