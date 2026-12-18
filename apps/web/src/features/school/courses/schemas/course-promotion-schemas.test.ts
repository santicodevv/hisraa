import { describe, expect, it } from "vitest";
import {
  awaitingGradesMessage,
  blockedTitle,
  decidedResult,
  matchesPromotionFilter,
  filterPromotionList,
  formatDecidedDate,
  pageWindow,
  promotionCounts,
  promotionReasonText,
  promotionTitle,
  buildPromotionRequest,
  canSeePromotionTab,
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

  it("describe hechos, no sugerencias: materias reprobadas o pendiente anterior", () => {
    const failed = row({
      suggestionReason: "TechnicalSubjectFailed",
      failedSubjects: [
        {
          subjectId: "m",
          name: "Electricidad",
          isTechnical: true,
          finalScore: 40,
          recoveryStatus: "Failed",
        },
      ],
    });
    expect(promotionReasonText(failed)).toBe("Reprobó: Electricidad");
    expect(promotionReasonText(row({ carriedSubjects: [carriedSubject("Failed", 2)] }))).toBe(
      "Matemáticas (2026-2027): examen reprobado, intento 2",
    );
    expect(promotionReasonText(row({ suggestedResult: "Repeats" }))).toBe(
      "Aprobó todas las materias",
    );
  });

  it("con examen pendiente bloquea y con examen reprobado repite automáticamente", () => {
    const waiting = row({
      suggestedResult: "Promoted",
      carriedSubjects: [carriedSubject("Pending")],
    });
    expect(isAwaitingGrades(waiting)).toBe(true);
    expect(blockedTitle(waiting)).toBe("Bloqueado: Examen pendiente");
    expect(awaitingGradesMessage(waiting)).toContain("Matemáticas (2026-2027): examen pendiente");

    const burned = row({
      suggestedResult: "Repeats",
      autoRepeats: true,
      carriedSubjects: [carriedSubject("Failed")],
      decision: null,
    });
    expect(isAwaitingGrades(burned)).toBe(false);
    expect(decidedResult(burned)).toBe("Repeats");
    expect(matchesPromotionFilter(burned, "decided")).toBe(true);
    expect(promotionCounts([burned]).results.Repeats).toBe(1);
  });

  it("bloquea la decisión mientras faltan notas o recuperaciones", () => {
    expect(isAwaitingGrades(row({ suggestedResult: "Incomplete" }))).toBe(true);
    expect(isAwaitingGrades(row({ suggestedResult: "PendingRecovery" }))).toBe(true);
    expect(isAwaitingGrades(row({ suggestedResult: "Promoted" }))).toBe(false);
  });

  it("resuelve borrador y decisión guardada; sin decisión no preselecciona nada", () => {
    expect(resolvePromotionRow(row(), undefined, all)).toMatchObject({
      result: null,
      dirty: false,
    });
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
    // Una decisión con una opción que el colegio desactivó no se preselecciona.
    const disabled = row({
      decision: { result: "SpecialEvaluation", note: null, decidedByName: "P", decidedAt: "x" },
    });
    expect(resolvePromotionRow(disabled, undefined, ["Promoted"]).result).toBeNull();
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

describe("lista de promoción tipo mockup", () => {
  const decision = {
    result: "Promoted" as const,
    note: null,
    decidedByName: "Prof",
    decidedAt: "2026-12-14T12:00:00Z",
  };
  const rows = [
    row({ enrollmentId: "a", suggestedResult: "Promoted" }),
    row({ enrollmentId: "b", suggestedResult: "PromotedWithPending" }),
    row({ enrollmentId: "c", suggestedResult: "Repeats", decision }),
    row({ enrollmentId: "d", suggestedResult: "Incomplete" }),
    row({ enrollmentId: "e", suggestedResult: "PendingRecovery" }),
  ];

  it("cuenta solo decisiones del tutor y excluye bloqueados", () => {
    const counts = promotionCounts(rows);
    expect(counts).toMatchObject({ all: 5, undecided: 2, decided: 1, blocked: 2 });
    expect(counts.results).toEqual({
      Promoted: 1,
      PromotedWithPending: 0,
      SpecialEvaluation: 0,
      Repeats: 0,
    });
  });

  it("filtra por estado y busca a la vez", () => {
    expect(filterPromotionList(rows, "", "undecided").map((item) => item.enrollmentId)).toEqual([
      "a",
      "b",
    ]);
    expect(filterPromotionList(rows, "", "decided")).toHaveLength(1);
    expect(filterPromotionList(rows, "", "blocked")).toHaveLength(2);
    expect(filterPromotionList(rows, "zzz", "all")).toHaveLength(0);
  });

  it("redacta motivos, bloqueos, fechas, título y ventana de páginas", () => {
    expect(promotionReasonText(row({ suggestedResult: "Promoted" }))).toBe(
      "Aprobó todas las materias",
    );
    expect(
      promotionReasonText(
        row({
          failedSubjects: [
            {
              subjectId: "m",
              name: "Lengua",
              isTechnical: false,
              finalScore: 50,
              recoveryStatus: null,
            },
          ],
        }),
      ),
    ).toBe("Reprobó: Lengua");
    expect(blockedTitle(row({ suggestedResult: "PendingRecovery" }))).toContain("Recuperación");
    expect(formatDecidedDate("2026-12-14T12:00:00Z")).toContain("14");
    expect(formatDecidedDate("x")).toBe("");
    expect(
      promotionTitle({ gradeName: "4.º de Secundaria", sectionName: "A", yearCode: "2026-2027" })
        .full,
    ).toBe("Promoción · 4.º de Secundaria A · 2026-2027");
    expect(pageWindow(1, 4)).toEqual([1, 2, 3, 4]);
    expect(pageWindow(6, 12)).toEqual([1, "gap-start", 5, 6, 7, "gap-end", 12]);
  });
});

function carriedSubject(status: "Pending" | "Passed" | "Failed", attempt = 1) {
  return {
    sourceEnrollmentId: "e1",
    subjectId: "s1",
    subjectName: "Matemáticas",
    originGradeName: "5.º de Secundaria",
    originYearCode: "2026-2027",
    minPassingScore: 70,
    examScore: status === "Pending" ? null : status === "Passed" ? 80 : 50,
    status,
    attempt,
  };
}
