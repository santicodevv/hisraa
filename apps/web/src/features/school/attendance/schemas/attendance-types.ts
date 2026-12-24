import type {
  AttendanceStatus,
  SectionAttendanceOverviewDto,
  SectionAttendanceRosterItemDto,
} from "@/lib/api/types";

export interface TeacherAttendanceCourseDto {
  teacherAssignmentId: string;
  academicYearId: string;
  academicYearName: string;
  isAcademicYearClosed: boolean;
  /** Null en una clase técnica: la asignación docente identifica la clase. */
  sectionId: string | null;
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

export interface AttendanceRosterRow extends SectionAttendanceRosterItemDto {
  isSaved: boolean;
  effectiveStatus: AttendanceStatus | null;
  effectiveJustificationNote: string;
  isDirty: boolean;
}

export interface AttendanceWorkspaceData {
  course: TeacherAttendanceCourseDto;
  attendanceDate: string;
  today?: string;
  overview: TeacherAttendanceOverviewDto | null;
  canRead: boolean;
  canRecord: boolean;
  csrfToken: string;
}

export interface RecordTeacherAttendanceRequest {
  teacherAssignmentId: string;
  sectionId: string | null;
  attendanceDate: string;
  entries: {
    enrollmentId: string;
    status: AttendanceStatus;
    justificationNote: string | null;
  }[];
}
