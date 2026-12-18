using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Enrollments.Contracts;

/// <summary>Opciones de promoción del colegio. <c>MaxPendingSubjects</c> va de 0 a 20.</summary>
public sealed record PromotionRuleDto(
    bool AllowPendingSubjects,
    int MaxPendingSubjects,
    bool UseSpecialEvaluation,
    bool TechnicalFailureRepeats,
    bool IsDefault);

public sealed record UpdatePromotionRuleCommand(
    bool AllowPendingSubjects,
    int MaxPendingSubjects,
    bool UseSpecialEvaluation,
    bool TechnicalFailureRepeats);

/// <summary>Asignatura que el estudiante debe del año anterior y salda con un examen aparte.</summary>
public sealed record CarriedSubjectDto(
    Guid SourceEnrollmentId,
    Guid SubjectId,
    string SubjectName,
    string OriginGradeName,
    string OriginYearCode,
    decimal MinPassingScore,
    decimal? ExamScore,
    string Status,
    int Attempt = 1);

public sealed record RecordPendingExamCommand(Guid SourceEnrollmentId, Guid SubjectId, decimal? ExamScore);

public sealed record GrantPendingExamRetryCommand(Guid SourceEnrollmentId, Guid SubjectId, string Reason);

/// <summary>Filtro de la sección Exámenes pendientes. <c>Status</c>: Pending, Passed o Failed.</summary>
public sealed record PendingExamQuery(Guid? AcademicYearId, string? Search, string? Status, int Page = 1, int PageSize = 10);

public sealed record PendingExamAttemptDto(
    int Number,
    decimal? Score,
    DateTimeOffset? RecordedAt,
    string? RecordedByName,
    string? GrantReason,
    string? GrantedByName);

public sealed record PendingExamItemDto(
    Guid SourceEnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    string? CurrentSectionLabel,
    Guid SubjectId,
    string SubjectName,
    string OriginGradeName,
    string OriginYearCode,
    decimal MinPassingScore,
    string Status,
    IReadOnlyList<PendingExamAttemptDto> Attempts,
    bool CanRecord,
    bool CanGrantRetry);

public sealed record PendingExamListDto(
    Guid? AcademicYearId,
    string? AcademicYearCode,
    bool YearClosed,
    bool IsAdministration,
    int Total,
    int Page,
    int PageSize,
    int PendingCount,
    int PassedCount,
    int FailedCount,
    IReadOnlyList<PendingExamItemDto> Items);

public sealed record SubjectOutcomeDto(
    Guid SubjectId,
    string SubjectName,
    decimal? FinalScore,
    int PublishedPeriods,
    bool IsFailed,
    decimal? CompletiveScore = null,
    decimal? ExtraordinaryScore = null,
    string? RecoveryStatus = null,
    decimal? RecoveryScore = null,
    bool IsTechnical = false);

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
    string? Notes,
    IReadOnlyList<Guid> PendingSubjectIds,
    IReadOnlyList<CarriedSubjectDto> CarriedSubjects,
    string SuggestedResult = "",
    string? SuggestionReason = null,
    string DecisionSource = "Suggestion",
    string? LeaderNote = null);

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

public sealed record PromotionFailedSubjectDto(
    Guid SubjectId,
    string Name,
    bool IsTechnical,
    decimal? FinalScore,
    string? RecoveryStatus);

public sealed record PromotionDecisionDto(string Result, string? Note, string? DecidedByName, DateTimeOffset DecidedAt);

public sealed record CoursePromotionRowDto(
    Guid EnrollmentId,
    Guid StudentId,
    string StudentCode,
    string FullName,
    string SuggestedResult,
    string? SuggestionReason,
    IReadOnlyList<PromotionFailedSubjectDto> FailedSubjects,
    PromotionDecisionDto? Decision,
    IReadOnlyList<CarriedSubjectDto>? CarriedSubjects = null,
    bool AutoRepeats = false);

public sealed record CoursePromotionDto(
    Guid SectionId,
    string SectionName,
    string GradeName,
    string YearCode,
    bool YearClosed,
    bool CanDecide,
    PromotionRuleDto Settings,
    IReadOnlyList<CoursePromotionRowDto> Rows);

public sealed record SetPromotionDecisionCommand(Guid SectionId, Guid EnrollmentId, string Result, string? Note);

public sealed record CourseRecoveryRowDto(
    Guid EnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    decimal FinalScore,
    decimal? CompletiveScore,
    decimal? ExtraordinaryScore,
    string RecoveryStatus,
    decimal? RecoveryScore);

public sealed record CourseSubjectRecoveryDto(
    Guid SectionId,
    Guid SubjectId,
    string SubjectName,
    bool IsTechnical,
    Guid AcademicYearId,
    string AcademicYearCode,
    bool YearClosed,
    decimal MinPassingScore,
    bool CanManage,
    IReadOnlyList<CourseRecoveryRowDto> Rows);

public sealed record RecordCourseRecoveryCommand(
    Guid SectionId,
    Guid SubjectId,
    Guid EnrollmentId,
    decimal? CompletiveScore,
    decimal? ExtraordinaryScore);

public interface IReinscriptionService
{
    Task<Result<CoursePromotionDto>> GetCoursePromotionAsync(Guid sectionId, CancellationToken cancellationToken = default);

    Task<Result> SetPromotionDecisionAsync(Guid actorUserId, SetPromotionDecisionCommand command, CancellationToken cancellationToken = default);

    Task<Result> ClearPromotionDecisionAsync(Guid actorUserId, Guid sectionId, Guid enrollmentId, CancellationToken cancellationToken = default);

    Task<Result<CourseSubjectRecoveryDto>> GetCourseSubjectRecoveriesAsync(Guid sectionId, Guid subjectId, CancellationToken cancellationToken = default);

    Task<Result<CourseRecoveryRowDto>> RecordCourseRecoveryAsync(Guid actorUserId, RecordCourseRecoveryCommand command, CancellationToken cancellationToken = default);

    Task<Result<PromotionRuleDto>> GetRuleAsync(CancellationToken cancellationToken = default);

    Task<Result<PromotionRuleDto>> UpdateRuleAsync(Guid actorUserId, UpdatePromotionRuleCommand command, CancellationToken cancellationToken = default);

    Task<Result<ReinscriptionOverviewDto>> GetOverviewAsync(Guid sourceAcademicYearId, Guid targetAcademicYearId, CancellationToken cancellationToken = default);

    Task<Result<SubjectOutcomeDto>> RecordRecoveryAsync(Guid actorUserId, RecordSubjectRecoveryCommand command, CancellationToken cancellationToken = default);

    Task<Result<CarriedSubjectDto>> RecordPendingExamAsync(Guid actorUserId, RecordPendingExamCommand command, CancellationToken cancellationToken = default);

    Task<Result<CarriedSubjectDto>> GrantPendingExamRetryAsync(Guid actorUserId, GrantPendingExamRetryCommand command, CancellationToken cancellationToken = default);

    Task<Result<PendingExamListDto>> ListPendingExamsAsync(PendingExamQuery query, CancellationToken cancellationToken = default);

    Task<Result<SaveReinscriptionsResultDto>> SaveAsync(Guid actorUserId, Guid sourceAcademicYearId, Guid targetAcademicYearId,
        IReadOnlyList<ReinscriptionItemCommand> items, CancellationToken cancellationToken = default);
}
