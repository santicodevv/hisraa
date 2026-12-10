import { describe, expect, it } from "vitest";
import { parsePublishedFinal } from "./published-final-view";
describe("lectura fiel de instantáneas publicadas", () => {
  it("lee AnnualFinal desde su propia política, nombres, períodos y final sin recalcular", () => {
    const parsed = parsePublishedFinal(
      JSON.stringify({
        Kind: "AnnualFinal",
        AcademicYearName: "Año histórico",
        SectionLabel: "Sección histórica",
        EvaluationPolicyName: "Política histórica v2",
        Student: {
          StudentCode: "OLD-001",
          StudentFullName: "Nombre histórico",
          Subjects: [
            { SubjectId: "math", PeriodScores: { P1: 1, P2: 2, P3: 3, P4: 4 }, FinalScore: 91.25 },
          ],
        },
        Subjects: [{ SubjectId: "math", SubjectCode: "OLD-MAT", SubjectName: "Materia histórica" }],
      }),
    );
    expect(parsed).toMatchObject({
      kind: "annual",
      policyName: "Política histórica v2",
      studentFullName: "Nombre histórico",
      subjects: [
        {
          subjectName: "Materia histórica",
          finalScore: 91.25,
          periodScores: { P1: 1, P2: 2, P3: 3, P4: 4 },
        },
      ],
    });
  });
  it("lee el formato legacy explícitamente y conserva cero como valor real", () => {
    const parsed = parsePublishedFinal(
      JSON.stringify({
        StudentFullName: "Estudiante histórico",
        PolicyName: "Política anterior",
        Subjects: [{ SubjectId: "math", NumericScore: 0 }],
      }),
    );
    expect(parsed).toMatchObject({
      kind: "legacy",
      policyName: "Política anterior",
      subjects: [{ finalScore: 0, subjectName: null }],
    });
  });
  it("no inventa ceros, nombres, políticas ni períodos cuando faltan datos", () => {
    const parsed = parsePublishedFinal(
      JSON.stringify({
        kind: "AnnualFinal",
        student: {
          subjects: [{ subjectId: "math", finalScore: "92", periodScores: { P1: null } }],
        },
        subjects: [{ subjectId: "math" }],
      }),
    );
    expect(parsed).toMatchObject({
      academicYearName: null,
      policyName: null,
      studentFullName: null,
      subjects: [{ finalScore: null, subjectName: null, periodScores: {} }],
    });
  });
  it.each([
    "not-json",
    "null",
    "[]",
    '{"Kind":"Unknown","Subjects":[]}',
    '{"Kind":"AnnualFinal","Subjects":[]}',
  ])("rechaza formato no interpretable %s", (value) =>
    expect(parsePublishedFinal(value)).toBeNull(),
  );
});
