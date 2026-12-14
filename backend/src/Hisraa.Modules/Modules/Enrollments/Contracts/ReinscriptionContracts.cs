using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Enrollments.Contracts;

public sealed record PromotionRuleDto(int RepeatThreshold, bool IsDefault);

public sealed record SubjectOutcomeDto(
    Guid SubjectId,
    string SubjectName,
    decimal? FinalScore,
    int PublishedPeriods,
    bool IsFailed,
    decimal? CompletiveScore = null,
    decimal? ExtraordinaryScore = null,
    string? RecoveryStatus = null,
    decimal? RecoveryScore = null);

public sealed record RecordSubjectRecoveryCommand(
    Guid SourceAcademicYearId,
    Guid SourceEnrollmentId,
    Guid SubjectId,
    decimal? CompletiveScore,
    decimal? ExtraordinaryScore);

public sealed record ReinscriptionRowDto(
    Guid SourceEnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    Guid SourceSectionId,
    string SourceSectionLabel,
    Guid SourceGradeLevelId,
    string SourceGradeLevelName,
    int FailedSubjectsCount,
    int IncompleteSubjectsCount,
    string ComputedResult,
    Guid? SuggestedGradeLevelId,
    IReadOnlyList<SubjectOutcomeDto> Subjects,
    Guid? ReinscriptionId,
    string? Status,
    string? FinalResult,
    Guid? TargetGradeLevelId,
    IReadOnlyList<Guid> ReceivedRequirementIds,
    string? Notes);

public sealed record ReinscriptionOverviewDto(
    Guid SourceAcademicYearId,
    Guid TargetAcademicYearId,
    decimal MinPassingScore,
    PromotionRuleDto Rule,
    IReadOnlyList<ReinscriptionRowDto> Rows);

public sealed record ReinscriptionItemCommand(
    Guid SourceEnrollmentId,
    string Status,
    string? FinalResult,
    Guid? TargetGradeLevelId,
    IReadOnlyList<Guid>? ReceivedRequirementIds,
    string? Notes);

public sealed record SaveReinscriptionsResultDto(int SavedCount, ReinscriptionOverviewDto Overview);

public interface IReinscriptionService
{
    Task<Result<PromotionRuleDto>> GetRuleAsync(CancellationToken cancellationToken = default);

    Task<Result<PromotionRuleDto>> UpdateRuleAsync(Guid actorUserId, int repeatThreshold, CancellationToken cancellationToken = default);

    Task<Result<ReinscriptionOverviewDto>> GetOverviewAsync(Guid sourceAcademicYearId, Guid targetAcademicYearId, CancellationToken cancellationToken = default);

    Task<Result<SubjectOutcomeDto>> RecordRecoveryAsync(Guid actorUserId, RecordSubjectRecoveryCommand command, CancellationToken cancellationToken = default);

    Task<Result<SaveReinscriptionsResultDto>> SaveAsync(Guid actorUserId, Guid sourceAcademicYearId, Guid targetAcademicYearId,
        IReadOnlyList<ReinscriptionItemCommand> items, CancellationToken cancellationToken = default);
}
