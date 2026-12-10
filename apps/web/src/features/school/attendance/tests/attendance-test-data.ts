import type {
  AttendanceWorkspaceData,
  TeacherAttendanceCourseDto,
  TeacherAttendanceOverviewDto,
} from "../schemas/attendance-types";

export const assignmentId = "0195b3c4-1111-7000-8000-000000000001";
export const course: TeacherAttendanceCourseDto = {
  teacherAssignmentId: assignmentId,
  academicYearId: "0195b3c4-1111-7000-8000-000000000002",
  academicYearName: "2026-2027",
  isAcademicYearClosed: false,
  sectionId: "0195b3c4-1111-7000-8000-000000000003",
  sectionLabel: "Primero A · Matutina",
  subjectId: "0195b3c4-1111-7000-8000-000000000004",
  subjectName: "Matemáticas de prueba",
  activeStudentCount: 2,
  recordedCount: 1,
};

export function attendanceOverview(): TeacherAttendanceOverviewDto {
  const summary = {
    totalDaysRecorded: 0,
    presentDays: 0,
    absentDays: 0,
    lateDays: 0,
    excusedDays: 0,
    cumulativeAttendancePercentage: 0,
  };
  return {
    selectedTeacherAssignmentId: assignmentId,
    selectedSubjectName: course.subjectName,
    selectedAcademicYearId: course.academicYearId,
    selectedAcademicYearName: course.academicYearName,
    selectedSectionId: course.sectionId,
    selectedSectionLabel: course.sectionLabel,
    selectedDate: "2026-11-30",
    metrics: {
      totalEnrolled: 2,
      recordedCount: 1,
      presentCount: 0,
      absentCount: 1,
      lateCount: 0,
      excusedCount: 0,
      dailyAttendancePercentage: 0,
    },
    roster: [
      {
        enrollmentId: "enrollment-a",
        studentId: "student-a",
        studentCode: "QA-001",
        studentFullName: "Estudiante de prueba A",
        nationalStudentId: null,
        attendanceRecordId: null,
        status: null,
        justificationNote: null,
        recordedByMembershipId: null,
        recordedByDisplayName: null,
        updatedAtUtc: null,
        cumulativeSummary: summary,
      },
      {
        enrollmentId: "enrollment-b",
        studentId: "student-b",
        studentCode: "QA-002",
        studentFullName: "Estudiante de prueba B",
        nationalStudentId: null,
        attendanceRecordId: "attendance-b",
        status: "Absent",
        justificationNote: "Nota guardada",
        recordedByMembershipId: "teacher-a",
        recordedByDisplayName: "Docente de prueba",
        updatedAtUtc: "2026-11-30T12:00:00Z",
        cumulativeSummary: summary,
      },
    ],
  };
}

export function attendanceData(): AttendanceWorkspaceData {
  return {
    teacherAssignmentId: assignmentId,
    attendanceDate: "2026-11-30",
    today: "2026-12-01",
    courses: [{ ...course }],
    overview: attendanceOverview(),
    initialProblem: null,
    canRead: true,
    canRecord: true,
    csrfToken: "csrf-qa",
  };
}

export function attendanceDataWithStudents(count = 23): AttendanceWorkspaceData {
  const data = attendanceData();
  const template = data.overview!.roster[0];
  data.overview!.roster = Array.from({ length: count }, (_, index) => ({
    ...template,
    enrollmentId: `enrollment-${String(index + 1).padStart(2, "0")}`,
    studentId: `student-${index + 1}`,
    studentCode: `QA-${String(index + 1).padStart(3, "0")}`,
    studentFullName: index === 0 ? "Ángel Pérez" : `Estudiante ${index + 1}`,
    nationalStudentId: index === 2 ? "NACIONAL-003" : null,
  }));
  data.overview!.metrics = {
    ...data.overview!.metrics,
    totalEnrolled: count,
    recordedCount: 0,
    absentCount: 0,
  };
  data.courses![0] = { ...data.courses![0], activeStudentCount: count, recordedCount: 0 };
  return data;
}
