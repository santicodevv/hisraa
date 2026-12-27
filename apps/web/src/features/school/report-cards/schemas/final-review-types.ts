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

export interface FinalSubjectDto {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  isTechnical?: boolean;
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
  technicalTrackName?: string | null;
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
