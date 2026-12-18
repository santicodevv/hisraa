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
  pickWorkingYears,
  reinscriptionRuleSchema,
  resolveReinscriptionRow,
  selectReinscriptionRequirements,
  summarizeReinscriptions,
  type ReinscriptionRowDto,
  type ReinscriptionSubjectDto,
  paginateReinscriptionRows,
  PENDING_EXAM_STATUS_META,
  REINSCRIPTION_DECIDED_RESULT_OPTIONS,
  REINSCRIPTION_RESULT_META,
  REINSCRIPTION_RESULT_ORDER,
  buildPendingExamRequest,
  describePendingExamHelp,
  describePromotionRule,
  describePromotionSettings,
  DEFAULT_REINSCRIPTION_RULE,
  ruleToFormValues,
  REINSCRIPTION_PAGE_SIZE,
  filterPendingExamRows,
  listCarryOverSubjects,
  listPendingExamRows,
  countReinscriptionDecisions,
  summarizePendingExams,
  type CarriedSubjectDto,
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
    pendingSubjectIds: [],
    carriedSubjects: [],
    reinscriptionId: null,
    status: null,
    finalResult: null,
    targetGradeLevelId: null,
    receivedRequirementIds: [],
    notes: null,
    suggestedResult: "Promoted",
    suggestionReason: null,
    decisionSource: "Suggestion",
    leaderNote: null,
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
    isTechnical: false,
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

  it("con año de trabajo: origen ese año y destino el siguiente", () => {
    const previous = year("2025-2026", "2025-08-01", true);
    const current = year("2026-2027", "2026-08-01", false);
    const next = year("2027-2028", "2027-08-01", true);
    const all = [next, previous, current];
    expect(pickWorkingYears(all, current.id)).toEqual({
      sourceId: current.id,
      targetId: next.id,
    });
    expect(pickWorkingYears(all, previous.id)).toEqual({
      sourceId: previous.id,
      targetId: current.id,
    });
    // Sin año siguiente vuelve a la regla de siempre.
    expect(pickWorkingYears(all, next.id)).toEqual(pickDefaultYears(all));
  });

  it("valida el máximo de pendientes entre 0 y 20", () => {
    const rule = (maxPendingSubjects: number) => ({
      ...DEFAULT_REINSCRIPTION_RULE,
      maxPendingSubjects,
    });
    expect(reinscriptionRuleSchema.safeParse(rule(0)).success).toBe(true);
    expect(reinscriptionRuleSchema.safeParse(rule(20)).success).toBe(true);
    expect(reinscriptionRuleSchema.safeParse(rule(-1)).success).toBe(false);
    expect(reinscriptionRuleSchema.safeParse(rule(21)).success).toBe(false);
    expect(reinscriptionRuleSchema.safeParse(rule(2.5)).success).toBe(false);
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
    const removed = localizeReinscriptionProblem({
      title: "Recovery.StudentRepeats",
      status: 409,
    });
    expect(removed.detail).toBeUndefined();
    expect(
      localizeReinscriptionProblem({ title: "PendingSubject.YearClosed", status: 409 }).detail,
    ).toContain("cerrado");
    expect(
      localizeReinscriptionProblem({ title: "PromotionRule.InvalidMaxPending", status: 400 })
        .detail,
    ).toContain("entre 0 y 20");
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

export function carried(over: Partial<CarriedSubjectDto> = {}): CarriedSubjectDto {
  return {
    sourceEnrollmentId: randomUUID(),
    subjectId: randomUUID(),
    subjectName: "Física",
    originGradeName: "3.º de Secundaria",
    originYearCode: "2024-2025",
    minPassingScore: 70,
    examScore: null,
    status: "Pending",
    ...over,
  };
}

describe("promoción con pendientes", () => {
  it("incluye el nuevo resultado en etiquetas, orden y opciones", () => {
    expect(REINSCRIPTION_RESULT_META.PromotedWithPending).toMatchObject({
      label: "Promovido con pendientes",
      variant: "warning",
    });
    expect(REINSCRIPTION_RESULT_ORDER).toEqual([
      "Promoted",
      "PromotedWithPending",
      "PendingRecovery",
      "Repeats",
      "SpecialEvaluation",
      "Incomplete",
    ]);
    expect(REINSCRIPTION_DECIDED_RESULT_OPTIONS.map((item) => item.value)).toContain(
      "PromotedWithPending",
    );
  });

  it("cuenta el nuevo resultado en el resumen y el filtro", () => {
    const rows = [row({ computedResult: "PromotedWithPending" }), row()];
    expect(summarizeReinscriptions(rows).results.PromotedWithPending).toBe(1);
    expect(
      filterReinscriptionRows(rows, {
        result: "PromotedWithPending",
        decision: "all",
        sectionId: "all",
        query: "",
      }),
    ).toHaveLength(1);
  });

  it("redacta la regla con el máximo de pendientes", () => {
    expect(describePromotionRule(2)).toBe(
      "Pasa de grado debiendo hasta 2 asignaturas; con más, repite.",
    );
    expect(describePromotionRule(1)).toContain("1 asignatura;");
  });

  it("calcula qué asignaturas arrastraría el estudiante", () => {
    const failed = subject({ recoveryStatus: "Failed" });
    const recovered = subject({ recoveryStatus: "Recovered" });
    const target = row({ subjects: [failed, recovered] });
    expect(listCarryOverSubjects(target, "PromotedWithPending")).toEqual([failed]);
    expect(listCarryOverSubjects(target, "Promoted")).toEqual([]);
    const saved = row({ subjects: [failed, recovered], pendingSubjectIds: [recovered.subjectId] });
    expect(listCarryOverSubjects(saved, "Promoted")).toEqual([recovered]);
  });
});

describe("asignaturas pendientes del año anterior", () => {
  it("rotula los estados", () => {
    expect(PENDING_EXAM_STATUS_META.Pending.label).toBe("Pendiente");
    expect(PENDING_EXAM_STATUS_META.Passed.label).toBe("Aprobada");
    expect(PENDING_EXAM_STATUS_META.Failed.label).toBe("Reprobada — repite el grado");
    expect(describePendingExamHelp(70)).toContain("Se aprueba con 70.");
  });

  it("arma la solicitud sin tenantId y acepta coma decimal", () => {
    const subjectDto = carried({ examScore: 80 });
    const built = buildPendingExamRequest(subjectDto, "72,5");
    expect(built).toEqual({
      ok: true,
      changed: true,
      request: {
        sourceEnrollmentId: subjectDto.sourceEnrollmentId,
        subjectId: subjectDto.subjectId,
        examScore: 72.5,
      },
    });
    expect(built.ok && built.request).not.toHaveProperty("tenantId");
    expect(buildPendingExamRequest(subjectDto, undefined)).toMatchObject({ changed: false });
    expect(buildPendingExamRequest(subjectDto, "")).toMatchObject({
      ok: true,
      request: { examScore: null },
    });
    expect(buildPendingExamRequest(subjectDto, "101").ok).toBe(false);
    expect(buildPendingExamRequest(subjectDto, "abc").ok).toBe(false);
  });

  it("lista y filtra solo estudiantes que deben asignaturas", () => {
    const ana = row({
      studentFullName: "Ana Pérez",
      carriedSubjects: [carried({ status: "Pending" })],
    });
    const luis = row({
      studentFullName: "Luis Gómez",
      carriedSubjects: [carried({ status: "Failed", examScore: 40 })],
    });
    const none = row({ studentFullName: "Sin deuda" });
    const rows = [ana, luis, none];
    expect(listPendingExamRows(rows)).toEqual([ana, luis]);
    expect(filterPendingExamRows(rows, { status: "all", query: "" })).toHaveLength(2);
    expect(filterPendingExamRows(rows, { status: "Pending", query: "" })).toEqual([ana]);
    expect(filterPendingExamRows(rows, { status: "Failed", query: "" })).toEqual([luis]);
    expect(filterPendingExamRows(rows, { status: "all", query: "gomez" })).toEqual([luis]);
  });
});

describe("decisión del encargado y evaluación especial", () => {
  it("etiqueta la evaluación especial y la ofrece como decisión", () => {
    expect(REINSCRIPTION_RESULT_META.SpecialEvaluation.label).toBe("Evaluación especial");
    expect(REINSCRIPTION_DECIDED_RESULT_OPTIONS.map((item) => item.value)).toContain(
      "SpecialEvaluation",
    );
    const rows = [row({ computedResult: "SpecialEvaluation" }), row()];
    expect(summarizeReinscriptions(rows).results.SpecialEvaluation).toBe(1);
  });

  it("la evaluación especial mantiene el grado actual", () => {
    const special = row({ computedResult: "SpecialEvaluation" });
    expect(resolveReinscriptionRow(special, undefined).gradeLevelId).toBe(
      special.sourceGradeLevelId,
    );
  });

  it("convierte la regla en valores de formulario y describe las opciones activas", () => {
    const rule = {
      allowPendingSubjects: false,
      maxPendingSubjects: 3,
      useSpecialEvaluation: true,
      technicalFailureRepeats: true,
      isDefault: false,
    };
    expect(ruleToFormValues(rule)).not.toHaveProperty("isDefault");
    expect(ruleToFormValues(undefined)).toEqual(DEFAULT_REINSCRIPTION_RULE);
    const lines = describePromotionSettings(rule);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("No se permite");
    expect(describePromotionSettings({ ...rule, ...DEFAULT_REINSCRIPTION_RULE })).toHaveLength(1);
  });

  it("traduce los errores de la decisión del encargado", () => {
    const mapped = localizeReinscriptionProblem({
      title: "PromotionDecision.OptionDisabled",
      status: 409,
    });
    expect(mapped.detail).toContain("desactivada");
    expect(
      localizeReinscriptionProblem({ title: "PromotionDecision.Forbidden", status: 403 }).detail,
    ).toContain("tutor");
  });

  it("pagina de 10 en 10", () => {
    const items = Array.from({ length: 23 }, (_, index) => index);
    expect(REINSCRIPTION_PAGE_SIZE).toBe(10);
    expect(paginateReinscriptionRows(items, 3).items).toHaveLength(3);
  });

  it("resume conteos de decisiones y exámenes pendientes para las barras de filtros", () => {
    const rows = [
      row({ status: null, carriedSubjects: [carried({ status: "Pending" })] }),
      row({ status: "Reinscribed", carriedSubjects: [carried({ status: "Failed" })] }),
      row({ status: "NotReturning" }),
    ];
    expect(countReinscriptionDecisions(summarizeReinscriptions(rows), rows.length)).toEqual({
      all: 3,
      Undecided: 1,
      Reinscribed: 1,
      NotReturning: 1,
    });
    expect(summarizePendingExams(rows)).toEqual({ all: 2, Pending: 1, Failed: 1 });
  });
});
