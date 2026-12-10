using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.ReportCards.Contracts;

public sealed record ReportCardsOverviewDto(
    Guid? SelectedAcademicYearId,
    string? SelectedAcademicYearName,
    Guid? SelectedSectionId,
    string? SelectedSectionLabel,
    string SelectedPeriodCode,
    Guid? ActiveEvaluationPolicyVersionId,
    string? ActiveEvaluationPolicyName,
    IReadOnlyList<StudentReportCardReadinessDto> StudentReadiness,
    IReadOnlyList<ReportCardSnapshotDto> Snapshots);

public sealed record StudentReportCardReadinessDto(
    Guid EnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    string? NationalStudentId,
    int RecordedSubjectsCount,
    int TotalGradeSubjectsCount,
    decimal? PeriodAverageScore,
    int LatestPublishedVersion,
    Guid? LatestSnapshotId,
    DateTimeOffset? LatestPublishedAtUtc);

public sealed record ReportCardSnapshotDto(
    Guid Id,
    Guid EnrollmentId,
    Guid StudentId,
    string StudentCode,
    string StudentFullName,
    string GradeAndSectionLabel,
    string AcademicYearName,
    Guid EvaluationPolicyVersionId,
    string EvaluationPolicyName,
    string PeriodCode,
    int VersionNumber,
    string ImmutablePayloadJson,
    Guid PublishedByMembershipId,
    string PublishedByDisplayName,
    DateTimeOffset PublishedAtUtc,
    Guid? SupersedesSnapshotId,
    string? CorrectionReason,
    Guid? FinalReviewId = null);

public sealed record PublishReportCardCommand(
    Guid EnrollmentId,
    Guid EvaluationPolicyVersionId,
    string PeriodCode,
    string? CorrectionReason = null);

public interface IReportCardsService
{
    Task<Result<IReadOnlyList<TutoredSectionDto>>> ListTutoredSectionsAsync(CancellationToken cancellationToken = default);
    Task<Result<FinalReviewWorkspaceDto>> GetFinalReviewAsync(Guid sectionId, CancellationToken cancellationToken = default);
    Task<Result<SectionFinalReviewDto>> ApproveFinalAsync(Guid sectionId, string sourceFingerprint, CancellationToken cancellationToken = default);
    Task<Result<FinalPublicationResultDto>> PublishFinalAsync(Guid sectionId, string sourceFingerprint, string? correctionReason, CancellationToken cancellationToken = default);

    Task<ReportCardsOverviewDto> GetReportCardsOverviewAsync(
        Guid? academicYearId = null,
        Guid? sectionId = null,
        string? periodCode = null,
        CancellationToken cancellationToken = default);

    Task<Result<ReportCardSnapshotDto>> PublishReportCardAsync(
        PublishReportCardCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<ReportCardPdfDownloadDto>> GenerateSnapshotPdfAsync(
        Guid snapshotId,
        CancellationToken cancellationToken = default);

    Task<Result<ReportCardPdfDownloadDto>> GeneratePeriodPdfAsync(
        Guid enrollmentId,
        string periodCode,
        CancellationToken cancellationToken = default);
}

public sealed record ReportCardPdfDownloadDto(string FileName, byte[] Content);

public sealed record TutoredSectionDto(Guid SectionId, Guid AcademicYearId, string AcademicYearName, string SectionLabel,
    bool CanReview, int MissingPublicationsCount, string? BlockedReason, IReadOnlyList<PendingFinalPublicationDto> PendingPublications);
public sealed record PendingFinalPublicationDto(Guid TeacherAssignmentId, Guid SubjectId, string SubjectCode, string SubjectName,
    string PeriodCode, string ReasonCode, string Reason);
public sealed record FinalSubjectDto(Guid SubjectId, string SubjectCode, string SubjectName);
public sealed record FinalSubjectScoreDto(Guid SubjectId, IReadOnlyDictionary<string, decimal> PeriodScores, decimal FinalScore, bool IsPassing);
public sealed record FinalStudentDto(Guid EnrollmentId, string StudentCode, string StudentFullName, IReadOnlyList<FinalSubjectScoreDto> Subjects);
public sealed record FinalReviewWorkspaceDto(Guid SectionId, string SectionLabel, Guid AcademicYearId, string AcademicYearName,
    Guid? EvaluationPolicyVersionId, string? EvaluationPolicyName, bool CanReview, bool CanApprove, bool CanPublish,
    string? BlockedReason, string? SourceFingerprint, Guid? ApprovedReviewId, IReadOnlyList<FinalSubjectDto> Subjects,
    IReadOnlyList<FinalStudentDto> Students, IReadOnlyList<ReportCardSnapshotDto> Snapshots,
    IReadOnlyList<PendingFinalPublicationDto> PendingPublications);
public sealed record SectionFinalReviewDto(Guid Id, string SourceFingerprint, DateTimeOffset ApprovedAtUtc);
public sealed record FinalPublicationResultDto(int PublishedCount, IReadOnlyList<Guid> SnapshotIds);
