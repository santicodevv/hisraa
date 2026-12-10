import { describe, expect, it } from "vitest";
import {
  gradingPeriod,
  gradingHref,
  matchesGradingQuery,
  periodCorrectionSchema,
  projectGradeDrafts,
} from "./grading-view";
import { gradeRow } from "../tests/grading-test-data";
describe("captura de calificaciones por carga y período", () => {
  it("limita captura a P1–P4 y nunca expone FINAL como período editable", () => {
    expect(gradingPeriod("FINAL")).toBe("P1");
    expect(gradingPeriod("P4")).toBe("P4");
    expect(gradingHref("own/id", "P2")).toBe("/grading/own%2Fid?period=P2");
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
  it("exige motivo explícito para abrir una corrección", () => {
    expect(periodCorrectionSchema.safeParse({ reason: "  " }).success).toBe(false);
    expect(periodCorrectionSchema.safeParse({ reason: "Corrección solicitada" }).success).toBe(
      true,
    );
  });
});
