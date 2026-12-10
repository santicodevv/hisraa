import type { GradingWorkspaceOverviewDto, StudentGradebookRowDto } from "@/lib/api/types";

export const GRADING_PERIODS = ["P1", "P2", "P3", "P4"] as const;
export type GradingPeriod = (typeof GRADING_PERIODS)[number];
export interface PeriodPublicationDto {
  periodCode: string;
  publicationId: string | null;
  versionNumber: number;
  isPublished: boolean;
  publishedAtUtc: string | null;
}
export interface GradingCourseDto {
  teacherAssignmentId: string;
  academicYearId: string;
  academicYearName: string;
  sectionId: string;
  sectionLabel: string;
  subjectId: string;
  subjectName: string;
  isAcademicYearClosed: boolean;
  periodPublications: PeriodPublicationDto[];
}
export interface TeacherGradeRowDto extends StudentGradebookRowDto {
  finalScore: number | null;
  isLocked: boolean;
  ownershipBlocked: boolean;
}
export interface TeacherGradingWorkspaceDto extends GradingWorkspaceOverviewDto {
  selectedTeacherAssignmentId: string | null;
  canRecord: boolean;
  canPublish: boolean;
  canReopen: boolean;
  blockedReason: string | null;
  periodPublications: PeriodPublicationDto[];
  gradebookRows: TeacherGradeRowDto[];
}
export interface GradeDraftRow extends TeacherGradeRowDto {
  scoreInput: string;
  isDirty: boolean;
}
