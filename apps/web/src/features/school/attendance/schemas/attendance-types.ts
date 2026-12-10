import type {
  AttendanceStatus,
  ProblemDetails,
  SectionAttendanceOverviewDto,
  SectionAttendanceRosterItemDto,
} from "@/lib/api/types";

export interface TeacherAttendanceCourseDto {
  teacherAssignmentId: string;
  academicYearId: string;
  academicYearName: string;
  isAcademicYearClosed: boolean;
  sectionId: string;
  sectionLabel: string;
  subjectId: string;
  subjectName: string;
  activeStudentCount: number;
  recordedCount: number;
}

export interface TeacherAttendanceOverviewDto extends SectionAttendanceOverviewDto {
  selectedTeacherAssignmentId: string | null;
  selectedSubjectName: string | null;
}

export interface AttendanceDraft {
  status: AttendanceStatus | null;
  justificationNote: string;
}

export interface AttendanceRangeMetrics {
  recordedCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  attendancePercentage: number;
}

export interface CourseAttendanceSummaryDto {
  teacherAssignmentId: string;
  academicYearId: string;
  academicYearName: string;
  sectionId: string;
  sectionLabel: string;
  subjectName: string;
  startDate: string;
  endDate: string;
  metrics: AttendanceRangeMetrics & { studentCount: number; recordedDatesCount: number };
  students: (AttendanceRangeMetrics & {
    enrollmentId: string;
    studentId: string;
    studentCode: string;
    studentFullName: string;
  })[];
}

export interface AttendanceRosterRow extends SectionAttendanceRosterItemDto {
  isSaved: boolean;
  effectiveStatus: AttendanceStatus | null;
  effectiveJustificationNote: string;
  isDirty: boolean;
}

export interface AttendanceWorkspaceData {
  teacherAssignmentId: string | null;
  attendanceDate: string;
  today?: string;
  courses: TeacherAttendanceCourseDto[] | null;
  overview: TeacherAttendanceOverviewDto | null;
  initialProblem: ProblemDetails | null;
  canRead: boolean;
  canRecord: boolean;
  csrfToken: string;
}

export interface RecordTeacherAttendanceRequest {
  teacherAssignmentId: string;
  sectionId: string;
  attendanceDate: string;
  entries: {
    enrollmentId: string;
    status: AttendanceStatus;
    justificationNote: string | null;
  }[];
}
