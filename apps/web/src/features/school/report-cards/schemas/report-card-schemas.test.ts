import { describe, expect, it } from "vitest";
import { finalWorkspace, finalSnapshot } from "../tests/final-review-test-data";
import { periodStatuses, sectionWorkspace } from "../tests/report-card-test-data";
import { canCompleteFinal, finalApprovalRows, isRectification } from "./final-approval";
import {
  defaultStudentId,
  filterReportCardStudents,
  formatScore,
  initialPeriod,
  isStudentAtRisk,
  notReadyMessage,
  observationSchema,
  pendingSubjectsText,
  periodStatusLabel,
  recoveryOutcome,
  schoolYearLabel,
} from "./report-card-schemas";

describe("estado de los boletines por período", () => {
  it("no repite «Año escolar» si el nombre ya lo trae", () => {
    expect(schoolYearLabel("2026-2027")).toBe("Año escolar 2026-2027");
    expect(schoolYearLabel("Año Escolar 2026-2027")).toBe("Año Escolar 2026-2027");
  });
  it("explica cada período en palabras cortas", () => {
    const labels = periodStatuses().map((item) => periodStatusLabel(item, 2));
    expect(labels).toEqual([
      "Listo",
      "Faltan 2 materias",
      "Sin iniciar",
      "Sin iniciar",
      "Faltan notas",
    ]);
    const base = { readyStudents: 0, pendingSubjects: [] };
    expect(periodStatusLabel({ ...base, periodCode: "FINAL", status: "AwaitingTutor" }, 2)).toBe(
      "Lo aprueba el tutor",
    );
    expect(
      periodStatusLabel({ ...base, periodCode: "P1", status: "Ready", readyStudents: 1 }, 2),
    ).toBe("1 de 2 listos");
  });
  it("abre en el último período que ya se puede entregar o en el pedido", () => {
    expect(initialPeriod(periodStatuses())).toBe("P2");
    expect(initialPeriod(periodStatuses(), "P1")).toBe("P1");
    expect(initialPeriod(periodStatuses(), "otro")).toBe("P2");
    expect(initialPeriod(periodStatuses().slice(2))).toBe("P1");
  });
  it("elige primero a un estudiante con boletín listo", () => {
    const { students } = sectionWorkspace();
    expect(defaultStudentId(students, "P2")).toBe("e2");
    expect(defaultStudentId(students, "P4")).toBe("e1");
    expect(defaultStudentId([], "P1")).toBeNull();
  });
  it("marca en riesgo solo con el boletín listo; la final usa el acumulado de P4", () => {
    const [ana] = sectionWorkspace().students;
    expect(isStudentAtRisk(ana, "P1")).toBe(true);
    expect(isStudentAtRisk(ana, "P2")).toBe(false);
    const final = { ...ana, readyPeriods: ["FINAL" as const], atRiskPeriods: ["P4" as const] };
    expect(isStudentAtRisk(final, "FINAL")).toBe(true);
  });
  it("busca sin acentos por nombre, código o técnica", () => {
    const { students } = sectionWorkspace();
    expect(filterReportCardStudents(students, "diaz")).toHaveLength(1);
    expect(filterReportCardStudents(students, "informatica")[0].enrollmentId).toBe("e1");
    expect(filterReportCardStudents(students, "")).toHaveLength(2);
  });
  it("dice qué falta y quién aprueba", () => {
    const [, p2] = periodStatuses();
    expect(notReadyMessage(p2, false)).toBe("En P2 falta que publiquen: Matemática y Redes I.");
    const final = {
      periodCode: "FINAL" as const,
      status: "AwaitingTutor" as const,
      readyStudents: 0,
      pendingSubjects: [],
    };
    expect(notReadyMessage(final, true)).toContain("Revisa y aprueba");
    expect(notReadyMessage(final, false)).toContain("Falta que el tutor");
    expect(pendingSubjectsText(["A", "B", "C", "D", "E", "F"])).toBe("A, B, C, D y 2 más");
  });
  it("no convierte una nota faltante en cero", () => {
    expect([formatScore(null), formatScore(0), formatScore(74.5)]).toEqual(["—", "0", "74.5"]);
  });
  it("limita la observación y describe la recuperación", () => {
    expect(observationSchema.safeParse("a".repeat(401)).success).toBe(false);
    const item = {
      subjectName: "Matemática",
      finalScore: 60,
      completiveScore: 80,
      extraordinaryScore: null,
      resultScore: 70,
    };
    expect(recoveryOutcome({ ...item, status: "Recovered" })).toBe("Aprobada 70");
    expect(recoveryOutcome({ ...item, status: "PendingExtraordinary" })).toBe("En proceso");
  });
});

describe("aprobación final del tutor", () => {
  it("pone primero a quienes reprobaron y nombra la materia", () => {
    const workspace = finalWorkspace(3);
    workspace.students[2].subjects[0] = {
      ...workspace.students[2].subjects[0],
      finalScore: 62,
      isPassing: false,
    };
    const rows = finalApprovalRows(workspace);
    expect(rows[0]).toMatchObject({
      enrollmentId: "enrollment-3",
      failed: [{ subjectName: "Matemáticas", finalScore: 62 }],
    });
    expect(finalApprovalRows(workspace, "angel")).toHaveLength(1);
  });
  it("solo permite completar lo que el servidor autoriza", () => {
    expect(canCompleteFinal(null)).toBe(false);
    expect(canCompleteFinal(finalWorkspace())).toBe(true);
    expect(canCompleteFinal({ ...finalWorkspace(), canApprove: false })).toBe(false);
    expect(canCompleteFinal({ ...finalWorkspace(), canApprove: false, canPublish: true })).toBe(
      true,
    );
    expect(canCompleteFinal({ ...finalWorkspace(), canReview: false })).toBe(false);
    expect(canCompleteFinal({ ...finalWorkspace(), sourceFingerprint: null })).toBe(false);
  });
  it("con una final ya emitida es una rectificación", () => {
    expect(isRectification(finalWorkspace())).toBe(false);
    expect(isRectification({ snapshots: [finalSnapshot()] })).toBe(true);
  });
});
