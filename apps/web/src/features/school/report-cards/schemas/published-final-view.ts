interface PublishedSubject {
  subjectId: string;
  subjectCode: string | null;
  subjectName: string | null;
  finalScore: number | null;
  periodScores: Record<string, number>;
}
export interface PublishedFinalView {
  kind: "annual" | "legacy";
  studentCode: string | null;
  studentFullName: string | null;
  academicYearName: string | null;
  sectionLabel: string | null;
  policyName: string | null;
  subjects: PublishedSubject[];
}
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const field = (value: Record<string, unknown>, name: string) =>
  value[name] ?? value[name[0].toLowerCase() + name.slice(1)];
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
const numeric = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
export function parsePublishedFinal(raw: string): PublishedFinalView | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!record(value)) return null;
    const kind = field(value, "Kind");
    const rawSubjects = field(value, "Subjects");
    if (!Array.isArray(rawSubjects)) return null;
    const metadata = rawSubjects.filter(record);
    if (kind === "AnnualFinal") {
      const student = field(value, "Student");
      if (!record(student)) return null;
      const rawScores = field(student, "Subjects");
      if (!Array.isArray(rawScores)) return null;
      const scores = rawScores.filter(record);
      const ids = [
        ...new Set(
          [...metadata, ...scores]
            .map((item) => text(field(item, "SubjectId")))
            .filter((id): id is string => id !== null),
        ),
      ];
      const subjects = ids.map((subjectId) => {
        const meta = metadata.find((item) => field(item, "SubjectId") === subjectId);
        const score = scores.find((item) => field(item, "SubjectId") === subjectId);
        const periods = score ? field(score, "PeriodScores") : null;
        const periodScores: Record<string, number> = {};
        if (record(periods))
          for (const [period, grade] of Object.entries(periods))
            if (numeric(grade) !== null) periodScores[period] = grade as number;
        return {
          subjectId,
          subjectCode: meta ? text(field(meta, "SubjectCode")) : null,
          subjectName: meta ? text(field(meta, "SubjectName")) : null,
          finalScore: score ? numeric(field(score, "FinalScore")) : null,
          periodScores,
        };
      });
      return {
        kind: "annual",
        studentCode: text(field(student, "StudentCode")),
        studentFullName: text(field(student, "StudentFullName")),
        academicYearName: text(field(value, "AcademicYearName")),
        sectionLabel: text(field(value, "SectionLabel")),
        policyName: text(field(value, "EvaluationPolicyName")),
        subjects,
      };
    }
    if (kind !== undefined && kind !== null) return null;
    const subjects = metadata.flatMap((item) => {
      const id = text(field(item, "SubjectId"));
      return id
        ? [
            {
              subjectId: id,
              subjectCode: text(field(item, "SubjectCode")),
              subjectName: text(field(item, "SubjectName")),
              finalScore: numeric(field(item, "NumericScore")),
              periodScores: {},
            },
          ]
        : [];
    });
    return {
      kind: "legacy",
      studentCode: text(field(value, "StudentCode")),
      studentFullName: text(field(value, "StudentFullName")),
      academicYearName: text(field(value, "AcademicYearName")),
      sectionLabel:
        [text(field(value, "GradeName")), text(field(value, "SectionName"))]
          .filter(Boolean)
          .join(" ") || null,
      policyName: text(field(value, "PolicyName")),
      subjects,
    };
  } catch {
    return null;
  }
}
