using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.TechnicalTracks.Contracts;

/// <summary>Plan de una técnica en un grado: los módulos técnicos que se cursan en ese grado.</summary>
public sealed record TechnicalTrackPlanDto(Guid GradeLevelId, string GradeLevelName, IReadOnlyList<Guid> SubjectIds);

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

public sealed record TechnicalTrackQuery(string? Search, int Page, int PageSize);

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
