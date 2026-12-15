using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Enrollments.Contracts;

/// <summary>Curso = sección concreta de un grado en un año (p. ej. «1.º de Primaria A»).</summary>
public sealed record CourseSummaryDto(
    Guid SectionId,
    string Label,
    Guid AcademicYearId,
    string AcademicYearCode,
    bool IsClosed,
    Guid GradeLevelId,
    string GradeLevelName,
    int GradeOrder,
    string SectionCode,
    string Shift,
    int Capacity,
    int ActiveCount,
    string? TutorName,
    bool IsTutor,
    int MySubjectCount,
    bool IsLeader = false);

public sealed record CourseListDto(
    Guid? AcademicYearId,
    string? AcademicYearCode,
    bool CanSeeAllCourses,
    bool CanManageStudents,
    IReadOnlyList<CourseSummaryDto> Courses);

public sealed record CourseStudentDto(
    Guid EnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    string Status,
    string? AdmissionType,
    bool? IsRepeatingGrade);

public sealed record CourseSubjectDto(
    Guid TeacherAssignmentId,
    Guid SubjectId,
    string SubjectName,
    string TeacherName,
    bool IsMine);

public sealed record CourseTransferTargetDto(Guid SectionId, string Label, int Capacity, int ActiveCount);

public sealed record CourseDetailDto(
    CourseSummaryDto Course,
    bool CanManageStudents,
    IReadOnlyList<CourseStudentDto> Students,
    IReadOnlyList<CourseSubjectDto> Subjects,
    IReadOnlyList<PlacementCandidateDto> Candidates,
    IReadOnlyList<CourseTransferTargetDto> TransferTargets);

public interface ICourseService
{
    Task<Result<CourseListDto>> ListAsync(Guid? academicYearId, CancellationToken cancellationToken = default);

    Task<Result<CourseDetailDto>> GetAsync(Guid sectionId, CancellationToken cancellationToken = default);
}
