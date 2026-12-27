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
    IReadOnlyList<CourseSummaryDto> Courses,
    IReadOnlyList<TechnicalClassDto> TechnicalClasses);

/// <summary>Clase técnica propia del docente: un módulo con los estudiantes de su técnica y grado, de varias secciones.</summary>
public sealed record TechnicalClassDto(
    Guid TeacherAssignmentId,
    Guid TechnicalGroupId,
    Guid SubjectId,
    string SubjectName,
    string TechnicalTrackName,
    string GradeLevelName,
    Guid AcademicYearId,
    string AcademicYearCode,
    bool IsClosed,
    int StudentCount,
    IReadOnlyList<string> SectionCodes);

public sealed record TechnicalClassStudentDto(Guid EnrollmentId, Guid StudentId, string StudentCode, string StudentFullName, string SectionCode);

/// <summary>Sección con estudiantes de la clase; con el año cerrado sirve para registrar sus recuperaciones.</summary>
public sealed record TechnicalClassSectionDto(Guid SectionId, string SectionCode);

public sealed record TechnicalClassDetailDto(TechnicalClassDto Class, IReadOnlyList<TechnicalClassStudentDto> Students, IReadOnlyList<TechnicalClassSectionDto> Sections);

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

/// <summary>Cuántos estudiantes del curso siguen cada técnica.</summary>
public sealed record CourseTechnicalTrackDto(Guid TechnicalTrackId, string Name, int StudentCount);

public sealed record CourseTransferTargetDto(Guid SectionId, string Label, int Capacity, int ActiveCount);

public sealed record CourseDetailDto(
    CourseSummaryDto Course,
    bool CanManageStudents,
    IReadOnlyList<CourseStudentDto> Students,
    IReadOnlyList<CourseSubjectDto> Subjects,
    IReadOnlyList<PlacementCandidateDto> Candidates,
    IReadOnlyList<CourseTransferTargetDto> TransferTargets,
    IReadOnlyList<CourseTechnicalTrackDto> TechnicalTracks);

public interface ICourseService
{
    Task<Result<CourseListDto>> ListAsync(Guid? academicYearId, CancellationToken cancellationToken = default);

    Task<Result<CourseDetailDto>> GetAsync(Guid sectionId, CancellationToken cancellationToken = default);

    /// <summary>Clase técnica del docente que consulta; las de otros docentes no existen para él.</summary>
    Task<Result<TechnicalClassDetailDto>> GetTechnicalClassAsync(Guid teacherAssignmentId, CancellationToken cancellationToken = default);
}
