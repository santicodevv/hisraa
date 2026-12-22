using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.TechnicalTracks.Contracts;

/// <summary>
/// Plan de una técnica en un grado: los módulos técnicos que se cursan en ese grado.
/// <c>EnrolledCount</c> es la ocupación del año consultado (0 si no se indicó año).
/// </summary>
public sealed record TechnicalTrackPlanDto(Guid GradeLevelId, string GradeLevelName, IReadOnlyList<Guid> SubjectIds, int EnrolledCount = 0);

public sealed record TechnicalTrackDto(
    Guid Id,
    string Code,
    string Name,
    int? Capacity,
    bool IsActive,
    IReadOnlyList<TechnicalTrackPlanDto> Plans);

public sealed record TechnicalTrackPageDto(
    int TotalCount,
    int Page,
    int PageSize,
    IReadOnlyList<TechnicalTrackDto> Items);

/// <summary>Grado donde se cursa una técnica (modalidad Técnico-Profesional).</summary>
public sealed record TechnicalGradeOptionDto(Guid Id, string DisplayName);

/// <summary>Materia técnica que se puede poner en el plan de una técnica.</summary>
public sealed record TechnicalSubjectOptionDto(Guid Id, string Code, string Name);

public sealed record TechnicalTrackOptionsDto(
    IReadOnlyList<TechnicalGradeOptionDto> Grades,
    IReadOnlyList<TechnicalSubjectOptionDto> Subjects);

public sealed record TechnicalTrackQuery(string? Search, int Page, int PageSize, Guid? AcademicYearId = null);

public sealed record SaveTechnicalTrackCommand(string Code, string Name, int? Capacity, bool IsActive);

public sealed record UpdateTechnicalPlanCommand(IReadOnlyList<Guid> SubjectIds);

public interface ITechnicalTrackService
{
    Task<Result<TechnicalTrackPageDto>> ListAsync(TechnicalTrackQuery query, CancellationToken cancellationToken = default);

    Task<TechnicalTrackOptionsDto> GetOptionsAsync(CancellationToken cancellationToken = default);

    Task<Result<TechnicalTrackDto>> CreateAsync(Guid actorUserId, SaveTechnicalTrackCommand command, CancellationToken cancellationToken = default);

    Task<Result<TechnicalTrackDto>> UpdateAsync(Guid actorUserId, Guid id, SaveTechnicalTrackCommand command, CancellationToken cancellationToken = default);

    Task<Result<TechnicalTrackDto>> UpdatePlanAsync(
        Guid actorUserId,
        Guid id,
        Guid gradeLevelId,
        UpdateTechnicalPlanCommand command,
        CancellationToken cancellationToken = default);
}


/// <summary>Técnica que se puede elegir para un grado y año, con su cupo disponible.</summary>
public sealed record TechnicalTrackAvailabilityDto(
    Guid Id,
    string Code,
    string Name,
    int? Capacity,
    int EnrolledCount,
    int? RemainingSeats,
    bool HasPlan);

/// <summary>Estudiante de un grado Técnico-Profesional que todavía no tiene técnica registrada.</summary>
public sealed record StudentWithoutTechnicalTrackDto(
    Guid EnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    Guid GradeLevelId,
    string GradeLevelName,
    string SectionCode,
    string Status);

public sealed record StudentsWithoutTechnicalTrackPageDto(
    int TotalCount,
    int Page,
    int PageSize,
    IReadOnlyList<StudentWithoutTechnicalTrackDto> Items);

public sealed record EnrollmentTechnicalTrackDto(
    Guid EnrollmentId,
    Guid? TechnicalTrackId,
    string? TechnicalTrackName);

/// <summary>Técnica del estudiante: se guarda en su matrícula de cada año y respeta el cupo por técnica, grado y año.</summary>
public interface ITechnicalEnrollmentService
{
    Task<Result<IReadOnlyList<TechnicalTrackAvailabilityDto>>> GetAvailabilityAsync(
        Guid academicYearId,
        Guid gradeLevelId,
        CancellationToken cancellationToken = default);

    Task<Result<StudentsWithoutTechnicalTrackPageDto>> ListStudentsWithoutTrackAsync(
        Guid academicYearId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<Result<EnrollmentTechnicalTrackDto>> AssignAsync(
        Guid actorUserId,
        Guid enrollmentId,
        Guid? technicalTrackId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Valida una técnica para una matrícula nueva o existente: módulo activo, grado Técnico-Profesional,
    /// técnica activa y cupo libre. Se llama dentro de la transacción del llamador, que ya tomó el bloqueo del colegio.
    /// </summary>
    Task<Result> ValidateAssignmentAsync(
        Guid tenantId,
        Guid academicYearId,
        Guid gradeLevelId,
        Guid technicalTrackId,
        Guid? exceptEnrollmentId,
        CancellationToken cancellationToken = default);
}
