import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  RECOVERY_STATUS_META,
  buildReinscriptionItems,
  buildSubjectRecoveryRequest,
  canEnterCompletive,
  canEnterExtraordinary,
  describeRecoveryFormulas,
  hasRecovery,
  parseRecoveryScore,
  describeBlockers,
  filterReinscriptionRows,
  localizeReinscriptionProblem,
  pickDefaultYears,
  reinscriptionRuleSchema,
  resolveReinscriptionRow,
  selectReinscriptionRequirements,
  summarizeReinscriptions,
  type ReinscriptionRowDto,
  type ReinscriptionSubjectDto,
  paginateReinscriptionRows,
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
export function subject(over: Partial<ReinscriptionSubjectDto> = {}): ReinscriptionSubjectDto {
  return {
    subjectId: randomUUID(),
    subjectName: "Matemática",
    finalScore: 55,
    publishedPeriods: 4,
    isFailed: true,
    completiveScore: null,
    extraordinaryScore: null,
    recoveryStatus: "PendingCompletive",
    recoveryScore: null,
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

describe("recuperación de materias", () => {
  it("etiqueta los estados de recuperación", () => {
    expect(RECOVERY_STATUS_META.PendingCompletive.label).toBe("Completiva pendiente");
    expect(RECOVERY_STATUS_META.PendingExtraordinary.label).toBe("Extraordinaria pendiente");
    expect(RECOVERY_STATUS_META.Recovered.label).toBe("Recuperada");
    expect(RECOVERY_STATUS_META.Failed.label).toContain("Reprobada");
  });

  it("habilita la extraordinaria solo si la completiva no aprobó", () => {
    expect(canEnterExtraordinary(subject({ recoveryStatus: "PendingCompletive" }))).toBe(false);
    expect(canEnterCompletive(subject({ recoveryStatus: "NotRequired" }))).toBe(false);
    expect(canEnterExtraordinary(subject({ recoveryStatus: "NotRequired" }))).toBe(false);
    expect(canEnterExtraordinary(subject({ recoveryStatus: "Recovered" }))).toBe(false);
    expect(
      canEnterExtraordinary(subject({ recoveryStatus: "Recovered", extraordinaryScore: 75 })),
    ).toBe(true);
    expect(canEnterExtraordinary(subject({ recoveryStatus: "PendingExtraordinary" }))).toBe(true);
    expect(canEnterExtraordinary(subject({ recoveryStatus: "Failed" }))).toBe(true);
    expect(canEnterCompletive(subject({ recoveryStatus: null, isFailed: false }))).toBe(false);
    expect(canEnterCompletive(subject())).toBe(true);
  });

  it("detecta filas con recuperación", () => {
    expect(hasRecovery(row({ subjects: [subject()] }))).toBe(true);
    expect(hasRecovery(row({ subjects: [subject({ recoveryStatus: null })] }))).toBe(false);
  });

  it("interpreta las notas escritas", () => {
    expect(parseRecoveryScore("")).toBeNull();
    expect(parseRecoveryScore(" 72,5 ")).toBe(72.5);
    expect(parseRecoveryScore("100")).toBe(100);
    expect(parseRecoveryScore("101")).toBeUndefined();
    expect(parseRecoveryScore("-1")).toBeUndefined();
    expect(parseRecoveryScore("abc")).toBeUndefined();
  });

  it("arma la solicitud y detecta cambios", () => {
    const item = subject({ completiveScore: 60 });
    const unchanged = buildSubjectRecoveryRequest("y1", "e1", item, undefined);
    expect(unchanged).toMatchObject({ ok: true, changed: false });
    const changed = buildSubjectRecoveryRequest("y1", "e1", item, {
      completive: "65",
      extraordinary: "80",
    });
    expect(changed).toEqual({
      ok: true,
      changed: true,
      request: {
        sourceAcademicYearId: "y1",
        sourceEnrollmentId: "e1",
        subjectId: item.subjectId,
        completiveScore: 65,
        extraordinaryScore: 80,
      },
    });
    expect(buildSubjectRecoveryRequest("y1", "e1", item, { completive: "x" }).ok).toBe(false);
    const request = changed.ok ? changed.request : {};
    expect(request).not.toHaveProperty("tenantId");
  });

  it("explica las fórmulas con el mínimo", () => {
    expect(describeRecoveryFormulas(70)).toBe(
      "Completiva: 50 % nota final + 50 % examen. Extraordinaria: 30 % nota final + 70 % examen. Se aprueba con 70.",
    );
  });

  it("traduce los códigos de recuperación", () => {
    const mapped = localizeReinscriptionProblem({
      title: "Recovery.StudentRepeats",
      status: 409,
    });
    expect(mapped.detail).toContain("repite el grado");
    expect(
      localizeReinscriptionProblem({ title: "SubjectRecovery.CompletiveRequired", status: 400 })
        .detail,
    ).toContain("completiva");
  });
});

describe("paginateReinscriptionRows", () => {
  it("pages rows by 10 and clamps the page", () => {
    const items = Array.from({ length: 45 }, (_, i) => i);
    expect(paginateReinscriptionRows(items, 1).items).toHaveLength(10);
    expect(paginateReinscriptionRows(items, 5)).toMatchObject({ page: 5, pages: 5, total: 45 });
    expect(paginateReinscriptionRows(items, 5).items).toEqual([40, 41, 42, 43, 44]);
    expect(paginateReinscriptionRows(items, 9).page).toBe(5);
    expect(paginateReinscriptionRows([], 1)).toMatchObject({ page: 1, pages: 1, total: 0 });
  });
});
