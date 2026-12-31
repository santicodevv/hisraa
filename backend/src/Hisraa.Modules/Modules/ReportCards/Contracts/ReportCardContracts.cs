using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.ReportCards.Contracts;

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

    /// <summary>Secciones cuyos boletines puede ver el usuario: todas para la administración, las suyas para el tutor.</summary>
    Task<Result<ReportCardSectionListDto>> ListSectionsAsync(Guid? academicYearId, CancellationToken cancellationToken = default);

    Task<Result<ReportCardSectionWorkspaceDto>> GetSectionAsync(Guid sectionId, CancellationToken cancellationToken = default);

    /// <summary>Contenido exacto del boletín de un estudiante, el mismo que imprime el PDF.</summary>
    Task<Result<ReportCardDocumentDto>> GetDocumentAsync(Guid enrollmentId, string periodCode, CancellationToken cancellationToken = default);

    Task<Result<ReportCardPdfDownloadDto>> GenerateSectionPdfAsync(Guid sectionId, string periodCode, CancellationToken cancellationToken = default);

    /// <summary>Guarda la observación del tutor; un texto vacío la retira.</summary>
    Task<Result> SaveObservationAsync(Guid enrollmentId, string periodCode, string? text, CancellationToken cancellationToken = default);
}

/// <summary>Estado de un período: NotStarted, Missing, Ready y, solo para la final, AwaitingTutor u Outdated.</summary>
public sealed record ReportCardPeriodStatusDto(string PeriodCode, string Status, int ReadyStudents, IReadOnlyList<string> PendingSubjects);

public sealed record ReportCardSectionDto(Guid SectionId, string SectionLabel, int StudentCount, string? TutorName, bool IsTutor,
    IReadOnlyList<ReportCardPeriodStatusDto> Periods);

public sealed record ReportCardSectionListDto(Guid? AcademicYearId, string? AcademicYearName, IReadOnlyList<ReportCardSectionDto> Sections);

public sealed record ReportCardStudentDto(Guid EnrollmentId, string StudentCode, string StudentFullName, string? TechnicalTrackName,
    IReadOnlyList<string> ReadyPeriods, IReadOnlyList<string> AtRiskPeriods);

public sealed record ReportCardSectionWorkspaceDto(Guid SectionId, string SectionLabel, Guid AcademicYearId, string AcademicYearName, bool YearClosed,
    string? TutorName, bool IsTutor, bool CanWriteObservations, decimal? MinPassingScore, string? BlockedReason,
    IReadOnlyList<ReportCardPeriodStatusDto> Periods, IReadOnlyList<ReportCardStudentDto> Students);

public sealed record ReportCardRowDto(string SubjectName, decimal? P1, decimal? P2, decimal? P3, decimal? P4, decimal? Final, bool IsPassing,
    ReportCardRecoveryDto? Recovery = null);

/// <summary>Columnas de completiva y extraordinaria: parte de la final, examen, parte del examen y resultado.</summary>
public sealed record ReportCardRecoveryDto(string Status, ReportCardExamDto? Completive, ReportCardExamDto? Extraordinary);
public sealed record ReportCardExamDto(decimal FinalShare, decimal ExamScore, decimal ExamShare, decimal Result);

public sealed record ReportCardDocumentDto(Guid EnrollmentId, string PeriodCode, string InstitutionName, string CenterCode, string Address,
    string AcademicYearName, string SectionLabel, string ShiftLabel, string StudentFullName, string StudentCode, string? TechnicalTrackName,
    string? TutorName, decimal MinPassingScore, decimal? Average, DateTimeOffset IssuedAtUtc, int? VersionNumber, bool IsOutdated,
    IReadOnlyList<ReportCardRowDto> Subjects, IReadOnlyList<ReportCardRowDto> TechnicalSubjects,
    string? Observation, bool CanWriteObservation);

public sealed record ReportCardPdfDownloadDto(string FileName, byte[] Content);

public sealed record TutoredSectionDto(Guid SectionId, Guid AcademicYearId, string AcademicYearName, string SectionLabel,
    bool CanReview, int MissingPublicationsCount, string? BlockedReason, IReadOnlyList<PendingFinalPublicationDto> PendingPublications);
public sealed record PendingFinalPublicationDto(Guid TeacherAssignmentId, Guid SubjectId, string SubjectCode, string SubjectName,
    string PeriodCode, string ReasonCode, string Reason);
public sealed record FinalSubjectDto(Guid SubjectId, string SubjectCode, string SubjectName, bool IsTechnical = false);
public sealed record FinalSubjectScoreDto(Guid SubjectId, IReadOnlyDictionary<string, decimal> PeriodScores, decimal FinalScore, bool IsPassing);
public sealed record FinalStudentDto(Guid EnrollmentId, string StudentCode, string StudentFullName, IReadOnlyList<FinalSubjectScoreDto> Subjects,
    string? TechnicalTrackName = null);
public sealed record FinalReviewWorkspaceDto(Guid SectionId, string SectionLabel, Guid AcademicYearId, string AcademicYearName,
    Guid? EvaluationPolicyVersionId, string? EvaluationPolicyName, bool CanReview, bool CanApprove, bool CanPublish,
    string? BlockedReason, string? SourceFingerprint, Guid? ApprovedReviewId, IReadOnlyList<FinalSubjectDto> Subjects,
    IReadOnlyList<FinalStudentDto> Students, IReadOnlyList<ReportCardSnapshotDto> Snapshots,
    IReadOnlyList<PendingFinalPublicationDto> PendingPublications);
public sealed record SectionFinalReviewDto(Guid Id, string SourceFingerprint, DateTimeOffset ApprovedAtUtc);
public sealed record FinalPublicationResultDto(int PublishedCount, IReadOnlyList<Guid> SnapshotIds);
