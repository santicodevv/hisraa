import type { FinalReviewWorkspaceDto } from "../schemas/final-review-types";
import type { ReportCardSnapshotDto } from "@/lib/api/types";
export function finalSnapshot(): ReportCardSnapshotDto {
  return {
    id: "snapshot",
    enrollmentId: "enrollment-1",
    studentId: "student-1",
    studentCode: "QA-1",
    studentFullName: "Ángel Pérez",
    gradeAndSectionLabel: "Primero A",
    academicYearName: "2026-2027",
    evaluationPolicyVersionId: "old-policy",
    evaluationPolicyName: "Política histórica",
    periodCode: "FINAL",
    versionNumber: 1,
    immutablePayloadJson: JSON.stringify({
      Kind: "AnnualFinal",
      AcademicYearName: "2026-2027",
      SectionLabel: "Primero A",
      EvaluationPolicyName: "Política histórica",
      Student: {
        StudentCode: "QA-1",
        StudentFullName: "Ángel Pérez",
        Subjects: [
          { SubjectId: "math", PeriodScores: { P1: 80, P2: 80, P3: 80, P4: 80 }, FinalScore: 80 },
        ],
      },
      Subjects: [
        { SubjectId: "math", SubjectCode: "MAT", SubjectName: "Matemáticas de la instantánea" },
      ],
    }),
    publishedByMembershipId: "tutor",
    publishedByDisplayName: "Docente tutor",
    publishedAtUtc: "2026-12-01T12:00:00Z",
    supersedesSnapshotId: null,
    correctionReason: null,
    finalReviewId: "review-issued",
  };
}
export function finalWorkspace(count = 23): FinalReviewWorkspaceDto {
  return {
    sectionId: "section",
    sectionLabel: "Primero A",
    academicYearId: "year",
    academicYearName: "2026-2027",
    evaluationPolicyVersionId: "policy",
    evaluationPolicyName: "Política de prueba v1",
    canReview: true,
    canApprove: true,
    canPublish: false,
    blockedReason: null,
    pendingPublications: [],
    sourceFingerprint: "server-fingerprint",
    approvedReviewId: null,
    subjects: [{ subjectId: "math", subjectCode: "MAT", subjectName: "Matemáticas" }],
    students: Array.from({ length: count }, (_, i) => ({
      enrollmentId: `enrollment-${i + 1}`,
      studentCode: `QA-${i + 1}`,
      studentFullName: i === 0 ? "Ángel Pérez" : `Estudiante ${i + 1}`,
      subjects: [
        {
          subjectId: "math",
          periodScores: { P1: 80, P2: 82, P3: 84, P4: 86 },
          finalScore: 83,
          isPassing: true,
        },
      ],
    })),
    snapshots: [],
  };
}
