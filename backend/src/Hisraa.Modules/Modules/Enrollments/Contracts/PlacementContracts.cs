using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Enrollments.Contracts;

public sealed record PlacementCandidateDto(
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    string Source,
    Guid GradeLevelId,
    string GradeLevelName,
    bool IsRepeatingGrade,
    string? PromotionResult,
    string? PreviousSchoolName,
    Guid? TechnicalTrackId = null,
    string? TechnicalTrackName = null,
    bool TechnicalTrackWithoutPlan = false);

public sealed record PlacementSectionDto(
    Guid SectionId,
    string SectionCode,
    Guid GradeLevelId,
    string GradeLevelName,
    string Shift,
    int Capacity,
    int ActiveCount);

public sealed record PlacementOverviewDto(
    Guid AcademicYearId,
    string AcademicYearCode,
    bool IsClosed,
    int PlacedCount,
    IReadOnlyList<PlacementCandidateDto> Candidates,
    IReadOnlyList<PlacementSectionDto> Sections);

public sealed record PlacementItemCommand(Guid StudentId, Guid SectionId);

public sealed record PlaceStudentsResultDto(int PlacedCount, PlacementOverviewDto Overview);

public interface IPlacementService
{
    Task<Result<PlacementOverviewDto>> GetOverviewAsync(Guid academicYearId, CancellationToken cancellationToken = default);

    Task<Result<PlaceStudentsResultDto>> PlaceAsync(Guid actorUserId, Guid academicYearId, IReadOnlyList<PlacementItemCommand> items,
        CancellationToken cancellationToken = default);
}
