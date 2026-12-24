using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Attendance.Contracts;

public sealed record SectionAttendanceOverviewDto(
    Guid? SelectedAcademicYearId,
    string? SelectedAcademicYearName,
    Guid? SelectedSectionId,
    string? SelectedSectionLabel,
    DateOnly SelectedDate,
    AttendanceDailyMetricsDto Metrics,
    IReadOnlyList<SectionAttendanceRosterItemDto> Roster,
    Guid? SelectedTeacherAssignmentId = null,
    string? SelectedSubjectName = null,
    Guid? SelectedTechnicalGroupId = null);

public sealed record TeacherAttendanceCourseDto(
    Guid TeacherAssignmentId,
    Guid AcademicYearId,
    string AcademicYearName,
    bool IsAcademicYearClosed,
    Guid? SectionId,
    string SectionLabel,
    Guid SubjectId,
    string SubjectName,
    int ActiveStudentCount,
    int RecordedCount,
    Guid? TechnicalGroupId = null);

public sealed record CourseAttendanceSummaryDto(
    Guid TeacherAssignmentId,
    Guid AcademicYearId,
    string AcademicYearName,
    Guid? SectionId,
    string SectionLabel,
    string SubjectName,
    DateOnly StartDate,
    DateOnly EndDate,
    AttendanceRangeMetricsDto Metrics,
    IReadOnlyList<StudentAttendanceRangeSummaryDto> Students,
    Guid? TechnicalGroupId = null);

public sealed record AttendanceRangeMetricsDto(
    int StudentCount,
    int RecordedDatesCount,
    int RecordedCount,
    int PresentCount,
    int AbsentCount,
    int LateCount,
    int ExcusedCount,
    decimal AttendancePercentage);

public sealed record StudentAttendanceRangeSummaryDto(
    Guid EnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    int RecordedCount,
    int PresentCount,
    int AbsentCount,
    int LateCount,
    int ExcusedCount,
    decimal AttendancePercentage,
    /// <summary>Sección del estudiante; solo en clases técnicas, que mezclan secciones.</summary>
    string? SectionCode = null);

public sealed record AttendanceDailyMetricsDto(
    int TotalEnrolled,
    int RecordedCount,
    int PresentCount,
    int AbsentCount,
    int LateCount,
    int ExcusedCount,
    decimal DailyAttendancePercentage);

public sealed record SectionAttendanceRosterItemDto(
    Guid EnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    string? NationalStudentId,
    Guid? AttendanceRecordId,
    string? Status,
    string? JustificationNote,
    Guid? RecordedByMembershipId,
    string? RecordedByDisplayName,
    DateTimeOffset? UpdatedAtUtc,
    StudentAttendanceSummaryDto CumulativeSummary,
    /// <summary>Sección del estudiante; solo en clases técnicas, que mezclan secciones.</summary>
    string? SectionCode = null);

public sealed record StudentAttendanceSummaryDto(
    int TotalDaysRecorded,
    int PresentDays,
    int AbsentDays,
    int LateDays,
    int ExcusedDays,
    decimal CumulativeAttendancePercentage);

public sealed record AttendanceEntryInput(
    Guid EnrollmentId,
    string Status,
    string? JustificationNote = null);

public sealed record RecordSectionAttendanceBatchCommand(
    Guid? SectionId,
    DateOnly AttendanceDate,
    IReadOnlyList<AttendanceEntryInput> Entries,
    Guid TeacherAssignmentId = default);

public sealed record AttendanceBatchRecordResultDto(
    Guid? SectionId,
    DateOnly AttendanceDate,
    int ProcessedCount,
    int CreatedCount,
    int UpdatedCount);

public interface IAttendanceService
{
    Task<Result<CourseAttendanceSummaryDto>> GetCourseAttendanceSummaryAsync(
        Guid teacherAssignmentId,
        DateOnly startDate,
        DateOnly endDate,
        CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<TeacherAttendanceCourseDto>>> ListMyCoursesAsync(
        DateOnly? attendanceDate = null,
        CancellationToken cancellationToken = default);

    Task<Result<SectionAttendanceOverviewDto>> GetSectionAttendanceOverviewAsync(
        Guid? academicYearId = null,
        Guid? sectionId = null,
        DateOnly? attendanceDate = null,
        Guid? teacherAssignmentId = null,
        CancellationToken cancellationToken = default);

    Task<Result<AttendanceBatchRecordResultDto>> RecordSectionAttendanceBatchAsync(
        RecordSectionAttendanceBatchCommand command,
        CancellationToken cancellationToken = default);
}
