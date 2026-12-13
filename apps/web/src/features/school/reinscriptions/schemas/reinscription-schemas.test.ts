import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildReinscriptionItems,
  describeBlockers,
  filterReinscriptionRows,
  localizeReinscriptionProblem,
  pickDefaultYears,
  reinscriptionRuleSchema,
  resolveReinscriptionRow,
  selectReinscriptionRequirements,
  summarizeReinscriptions,
  type ReinscriptionRowDto,
} from "./reinscription-schemas";
import type { DocumentRequirementDto } from "../../admissions/schemas/admission-schemas";
import type { AcademicYearDto } from "@/lib/api/types";

export function row(over: Partial<ReinscriptionRowDto> = {}): ReinscriptionRowDto {
  return {
    sourceEnrollmentId: randomUUID(),
    studentId: randomUUID(),
    studentCode: "EST-001",
    studentFullName: "Ana Pérez",
    sourceSectionId: randomUUID(),
    sourceSectionLabel: "4.º A",
    sourceGradeLevelId: randomUUID(),
    sourceGradeLevelName: "4.º de Primaria",
    failedSubjectsCount: 0,
    incompleteSubjectsCount: 0,
    computedResult: "Promoted",
    suggestedGradeLevelId: randomUUID(),
    subjects: [],
    reinscriptionId: null,
    status: null,
    finalResult: null,
    targetGradeLevelId: null,
    receivedRequirementIds: [],
    notes: null,
    ...over,
  };
}
function year(code: string, startDate: string, isClosed: boolean): AcademicYearDto {
  return {
    id: randomUUID(),
    code,
    name: code,
    startDate,
    endDate: startDate,
    isClosed,
    sectionsCount: 0,
    createdAtUtc: startDate,
  };
}
function requirement(over: Partial<DocumentRequirementDto>): DocumentRequirementDto {
  return {
    id: randomUUID(),
    documentTypeCode: "X",
    displayName: "Documento",
    scope: "Student",
    appliesToAdmissionType: "All",
    isMandatory: false,
    isActive: true,
    ...over,
  };
}

describe("esquemas de reinscripción", () => {
  it("elige el año abierto como destino y el anterior como origen", () => {
    const old = year("2024-2025", "2024-08-01", true);
    const previous = year("2025-2026", "2025-08-01", true);
    const open = year("2026-2027", "2026-08-01", false);
    expect(pickDefaultYears([old, open, previous])).toEqual({
      sourceId: previous.id,
      targetId: open.id,
    });
    expect(pickDefaultYears([open])).toEqual({ sourceId: "", targetId: open.id });
    expect(pickDefaultYears([])).toEqual({ sourceId: "", targetId: "" });
  });

  it("valida el umbral entre 1 y 20", () => {
    expect(reinscriptionRuleSchema.safeParse({ repeatThreshold: 3 }).success).toBe(true);
    expect(reinscriptionRuleSchema.safeParse({ repeatThreshold: 0 }).success).toBe(false);
    expect(reinscriptionRuleSchema.safeParse({ repeatThreshold: 21 }).success).toBe(false);
    expect(reinscriptionRuleSchema.safeParse({ repeatThreshold: 2.5 }).success).toBe(false);
  });

  it("filtra requisitos de reinscripción activos", () => {
    const all = requirement({ appliesToAdmissionType: "All" });
    const returning = requirement({ appliesToAdmissionType: "Returning" });
    const list = selectReinscriptionRequirements([
      all,
      returning,
      requirement({ appliesToAdmissionType: "NewAdmission" }),
      requirement({ appliesToAdmissionType: "Transfer" }),
      requirement({ isActive: false }),
    ]);
    expect(list.map((item) => item.id)).toEqual([all.id, returning.id]);
  });

  it("prefija el grado sugerido y vuelve al grado actual cuando repite", () => {
    const promoted = row();
    expect(resolveReinscriptionRow(promoted, undefined).gradeLevelId).toBe(
      promoted.suggestedGradeLevelId,
    );
    const resolved = resolveReinscriptionRow(promoted, { finalResult: "Repeats" });
    expect(resolved.result).toBe("Repeats");
    expect(resolved.gradeLevelId).toBe(promoted.sourceGradeLevelId);
    const saved = row({ targetGradeLevelId: randomUUID() });
    expect(resolveReinscriptionRow(saved, undefined).gradeLevelId).toBe(saved.targetGradeLevelId);
    expect(resolveReinscriptionRow(saved, { targetGradeLevelId: "x" }).gradeLevelId).toBe("x");
  });

  it("bloquea reinscribir con notas incompletas hasta elegir resultado", () => {
    const incomplete = row({ computedResult: "Incomplete", suggestedGradeLevelId: null });
    const blocked = buildReinscriptionItems([incomplete], {}, "Reinscribed");
    expect(blocked.items).toHaveLength(0);
    expect(describeBlockers(blocked.blockers)).toContain("Ana Pérez");
    const gradeId = randomUUID();
    const ok = buildReinscriptionItems(
      [incomplete],
      {
        [incomplete.sourceEnrollmentId]: { finalResult: "Promoted", targetGradeLevelId: gradeId },
      },
      "Reinscribed",
    );
    expect(ok.blockers).toHaveLength(0);
    expect(ok.items[0]).toMatchObject({
      status: "Reinscribed",
      finalResult: "Promoted",
      targetGradeLevelId: gradeId,
    });
  });

  it("omite el resultado calculado y no exige grado a quien no regresa", () => {
    const promoted = row({ notes: "  Nota  " });
    const built = buildReinscriptionItems([promoted], {}, "Reinscribed");
    expect(built.items[0]).not.toHaveProperty("finalResult");
    expect(built.items[0]?.notes).toBe("Nota");
    const none = row({ computedResult: "Incomplete", suggestedGradeLevelId: null });
    const leaving = buildReinscriptionItems([none], {}, "NotReturning");
    expect(leaving.blockers).toHaveLength(0);
    expect(leaving.items[0]).toEqual({
      sourceEnrollmentId: none.sourceEnrollmentId,
      status: "NotReturning",
    });
  });

  it("descarta documentos que ya no son requisitos válidos", () => {
    const valid = randomUUID();
    const built = buildReinscriptionItems(
      [row({ receivedRequirementIds: [valid, randomUUID()] })],
      {},
      "Reinscribed",
      new Set([valid]),
    );
    expect(built.items[0]?.receivedRequirementIds).toEqual([valid]);
  });

  it("resume y filtra filas", () => {
    const rows = [
      row({ studentFullName: "Álvaro Díaz", status: "Reinscribed" }),
      row({ computedResult: "Repeats", status: "NotReturning" }),
      row({ computedResult: "Incomplete" }),
    ];
    const summary = summarizeReinscriptions(rows);
    expect(summary).toMatchObject({ reinscribed: 1, notReturning: 1, undecided: 1 });
    expect(summary.results.Repeats).toBe(1);
    const base = { result: "all", decision: "all", sectionId: "all", query: "" } as const;
    expect(filterReinscriptionRows(rows, { ...base, query: "alvaro" })).toHaveLength(1);
    expect(filterReinscriptionRows(rows, { ...base, decision: "Undecided" })).toHaveLength(1);
    expect(filterReinscriptionRows(rows, { ...base, result: "Repeats" })).toHaveLength(1);
    expect(
      filterReinscriptionRows(rows, { ...base, sectionId: rows[0]!.sourceSectionId }),
    ).toHaveLength(1);
  });

  it("traduce los códigos de error del backend", () => {
    const localized = localizeReinscriptionProblem({
      title: "Reinscription.TargetClosed",
      status: 409,
    });
    expect(localized.detail).toContain("cerrado");
    const other = { title: "Otro", status: 500 };
    expect(localizeReinscriptionProblem(other)).toBe(other);
  });
});
