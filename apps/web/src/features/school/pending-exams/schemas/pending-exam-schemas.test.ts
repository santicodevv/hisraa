import { describe, expect, it } from "vitest";
import {
  currentAttemptNumber,
  describeAttempt,
  filterCount,
  parseExamScore,
  pendingExamQueryString,
  scoreInputValue,
  validateRetryReason,
  type PendingExamItemDto,
  type PendingExamListDto,
} from "./pending-exam-schemas";

const item = (overrides: Partial<PendingExamItemDto> = {}): PendingExamItemDto => ({
  sourceEnrollmentId: "e1",
  studentId: "st1",
  studentCode: "EST-1",
  studentFullName: "Ana Pérez",
  currentSectionLabel: "6.º A",
  subjectId: "s1",
  subjectName: "Matemáticas",
  originGradeName: "5.º",
  originYearCode: "2026-2027",
  minPassingScore: 70,
  status: "Pending",
  attempts: [],
  canRecord: true,
  canGrantRetry: false,
  ...overrides,
});

describe("exámenes pendientes", () => {
  it("arma la consulta con año, búsqueda, estado y página sin enviar el colegio", () => {
    const query = new URLSearchParams(
      pendingExamQueryString({ academicYearId: "y1", search: "  ana ", status: "Failed", page: 2 }),
    );
    expect(Object.fromEntries(query)).toEqual({
      academicYearId: "y1",
      search: "ana",
      status: "Failed",
      page: "2",
      pageSize: "10",
    });
    expect(pendingExamQueryString({ status: "all" })).toBe("page=1&pageSize=10");
  });

  it("valida la nota con coma decimal y entre 0 y 100", () => {
    expect(parseExamScore("72,5")).toEqual({ ok: true, score: 72.5 });
    expect(parseExamScore("100")).toEqual({ ok: true, score: 100 });
    expect(parseExamScore("").ok).toBe(false);
    expect(parseExamScore("101").ok).toBe(false);
    expect(parseExamScore("abc").ok).toBe(false);
  });

  it("muestra el intento en curso y su nota", () => {
    const failed = item({
      status: "Failed",
      attempts: [
        {
          number: 1,
          score: 50,
          recordedAt: null,
          recordedByName: "Prof.",
          grantReason: null,
          grantedByName: null,
        },
      ],
    });
    expect(currentAttemptNumber(item())).toBe(1);
    expect(scoreInputValue(failed, undefined)).toBe("50");
    expect(scoreInputValue(failed, "8")).toBe("8");
    expect(describeAttempt(failed.attempts[0]!, 70)).toBe("Intento 1: 50 (reprobado)");
  });

  it("exige motivo para dar otra oportunidad", () => {
    expect(validateRetryReason(" a ")).toContain("mínimo 3");
    expect(validateRetryReason("Excusa médica")).toBeNull();
    expect(validateRetryReason("x".repeat(301))).toContain("300");
  });

  it("cuenta por estado", () => {
    const list = { pendingCount: 2, passedCount: 1, failedCount: 3 } as PendingExamListDto;
    expect(filterCount(list, "all")).toBe(6);
    expect(filterCount(list, "Failed")).toBe(3);
    expect(filterCount(null, "all")).toBe(0);
  });
});
