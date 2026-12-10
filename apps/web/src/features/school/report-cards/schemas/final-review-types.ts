import type { ReportCardSnapshotDto } from "@/lib/api/types";

export interface PendingFinalPublicationDto {
  teacherAssignmentId: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  periodCode: string;
  reasonCode: string;
  reason: string;
}

export interface TutoredSectionDto {
  sectionId: string;
  academicYearId: string;
  academicYearName: string;
  sectionLabel: string;
  canReview: boolean;
  missingPublicationsCount: number;
  blockedReason: string | null;
  pendingPublications: PendingFinalPublicationDto[];
}
export interface FinalSubjectDto {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
}
export interface FinalSubjectScoreDto {
  subjectId: string;
  periodScores: Record<string, number>;
  finalScore: number;
  isPassing: boolean;
}
export interface FinalStudentDto {
  enrollmentId: string;
  studentCode: string;
  studentFullName: string;
  subjects: FinalSubjectScoreDto[];
}
export interface FinalReviewWorkspaceDto {
  sectionId: string;
  sectionLabel: string;
  academicYearId: string;
  academicYearName: string;
  evaluationPolicyVersionId: string | null;
  evaluationPolicyName: string | null;
  canReview: boolean;
  canApprove: boolean;
  canPublish: boolean;
  blockedReason: string | null;
  pendingPublications: PendingFinalPublicationDto[];
  sourceFingerprint: string | null;
  approvedReviewId: string | null;
  subjects: FinalSubjectDto[];
  students: FinalStudentDto[];
  snapshots: ReportCardSnapshotDto[];
}
