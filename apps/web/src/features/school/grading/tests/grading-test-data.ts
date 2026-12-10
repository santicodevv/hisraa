import type {
  TeacherGradeRowDto,
  TeacherGradingWorkspaceDto,
  GradingCourseDto,
} from "../schemas/grading-types";
import type { TeacherGradingData } from "../hooks/use-teacher-grading";
export const gradingAssignmentId = "0195b3c4-1111-7000-8000-000000000001";
export function gradeRow(index = 1): TeacherGradeRowDto {
  return {
    enrollmentId: `enrollment-${index}`,
    studentId: `student-${index}`,
    studentCode: `QA-${index}`,
    studentFullName: index === 1 ? "Ángel Pérez" : `Estudiante ${index}`,
    gradeEntryId: null,
    numericScore: null,
    status: null,
    isPassing: null,
    recordedByMembershipId: null,
    recordedByDisplayName: null,
    approvedByMembershipId: null,
    approvedByDisplayName: null,
    correctionReason: null,
    updatedAtUtc: null,
    periodScores: {},
    finalScore: null,
    isLocked: false,
    ownershipBlocked: false,
  };
}
export function gradingWorkspace(count = 23): TeacherGradingWorkspaceDto {
  return {
    selectedAcademicYearId: "year",
    selectedAcademicYearName: "2026-2027",
    selectedSectionId: "section",
    selectedSectionLabel: "Primero A",
    selectedSubjectId: "subject",
    selectedSubjectName: "Matemáticas",
    selectedPeriodCode: "P1",
    selectedTeacherAssignmentId: gradingAssignmentId,
    policies: [],
    activePolicy: {
      id: "policy",
      academicYearId: "year",
      academicYearName: "2026-2027",
      policyCode: "QA-POLICY",
      versionNumber: 1,
      name: "Política de prueba",
      rulesSpecificationJson: '{"FinalCalculation":"FourPeriodArithmeticMean"}',
      minPassingScore: 70,
      enabledPeriods: ["P1", "P2", "P3", "P4"],
      isValidatedWithPilotSchool: false,
      createdAtUtc: "2026-08-01T00:00:00Z",
    },
    metrics: {
      totalStudentsInSection: count,
      gradedStudentsCount: 0,
      approvedEntriesCount: 0,
      publishedEntriesCount: 0,
      averageScore: 0,
      passingStudentsCount: 0,
      minPassingScore: 70,
    },
    gradebookRows: Array.from({ length: count }, (_, i) => gradeRow(i + 1)),
    canRecord: true,
    canPublish: false,
    canReopen: false,
    blockedReason: null,
    periodPublications: [],
  };
}
export function gradingCourse(): GradingCourseDto {
  return {
    teacherAssignmentId: gradingAssignmentId,
    academicYearId: "year",
    academicYearName: "2026-2027",
    sectionId: "section",
    sectionLabel: "Primero A",
    subjectId: "subject",
    subjectName: "Matemáticas",
    isAcademicYearClosed: false,
    periodPublications: [],
  };
}
export function gradingData(): TeacherGradingData {
  return {
    assignmentId: gradingAssignmentId,
    period: "P1",
    page: 1,
    courses: [gradingCourse()],
    workspace: gradingWorkspace(),
    canRead: true,
    csrfToken: "csrf-qa",
    initialProblem: null,
  };
}
