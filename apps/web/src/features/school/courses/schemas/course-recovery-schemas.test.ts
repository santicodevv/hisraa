import { describe, expect, it } from "vitest";
import {
  buildCourseRecoveryRequest,
  canEnterCourseCompletive,
  canEnterCourseExtraordinary,
  localizeCourseRecoveryProblem,
  resolveCourseRecoveryInputs,
  type CourseRecoveryRowDto,
} from "./course-recovery-schemas";

function recoveryRow(over: Partial<CourseRecoveryRowDto> = {}): CourseRecoveryRowDto {
  return {
    enrollmentId: "e1",
    studentId: "st1",
    studentCode: "EST-001",
    studentFullName: "Ana Pérez",
    finalScore: 58,
    completiveScore: null,
    extraordinaryScore: null,
    recoveryStatus: "PendingCompletive",
    recoveryScore: null,
    ...over,
  };
}

describe("course-recovery-schemas", () => {
  it("habilita completiva salvo NotRequired y extraordinaria solo cuando corresponde", () => {
    expect(canEnterCourseCompletive(recoveryRow())).toBe(true);
    expect(canEnterCourseCompletive(recoveryRow({ recoveryStatus: "NotRequired" }))).toBe(false);
    expect(canEnterCourseExtraordinary(recoveryRow())).toBe(false);
    expect(
      canEnterCourseExtraordinary(recoveryRow({ recoveryStatus: "PendingExtraordinary" })),
    ).toBe(true);
    expect(canEnterCourseExtraordinary(recoveryRow({ extraordinaryScore: 75 }))).toBe(true);
  });

  it("valida notas entre 0 y 100 y exige completiva antes de extraordinaria", () => {
    const row = recoveryRow();
    expect(buildCourseRecoveryRequest(row, undefined)).toEqual({
      ok: true,
      request: { completiveScore: null, extraordinaryScore: null },
      changed: false,
    });
    expect(buildCourseRecoveryRequest(row, { completive: "82,5" })).toEqual({
      ok: true,
      request: { completiveScore: 82.5, extraordinaryScore: null },
      changed: true,
    });
    expect(buildCourseRecoveryRequest(row, { completive: "105" }).ok).toBe(false);
    expect(buildCourseRecoveryRequest(row, { extraordinary: "80" }).ok).toBe(false);
  });

  it("resuelve entradas desde borrador o valor guardado y traduce errores", () => {
    const row = recoveryRow({ completiveScore: 64.5 });
    expect(resolveCourseRecoveryInputs(row, undefined)).toEqual({
      completive: "64.5",
      extraordinary: "",
    });
    expect(
      localizeCourseRecoveryProblem({ title: "Recovery.Forbidden", status: 403 }).detail,
    ).toContain("docente asignado");
    expect(
      localizeCourseRecoveryProblem({ title: "Recovery.YearOpen", status: 409 }).detail,
    ).toContain("Cierra el año escolar");
  });
});
