using System.Text.RegularExpressions;
using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;
namespace Hisraa.Modules.Modules.Grading.Domain;

public sealed class GradePeriodPublication : TenantScopedEntity
{
    public Guid TeacherAssignmentId { get; private set; }
    /// <summary>Clase publicada: exactamente una de las dos, sección o grupo técnico.</summary>
    public Guid? SectionId { get; private set; }
    public Guid? TechnicalGroupId { get; private set; }
    public Guid AcademicYearId { get; private set; }
    public Guid EvaluationPolicyVersionId { get; private set; }
    public string PeriodCode { get; private set; } = string.Empty;
    public int VersionNumber { get; private set; }
    public Guid PublishedByMembershipId { get; private set; }
    public DateTimeOffset PublishedAtUtc { get; private set; }
    public bool IsCurrent { get; private set; } = true;
    public DateTimeOffset? ReopenedAtUtc { get; private set; }
    public string? ReopenReason { get; private set; }
    public Guid? SupersedesPublicationId { get; private set; }
    public string RosterFingerprint { get; private set; } = string.Empty;
    public int EnrollmentCount { get; private set; }
    private GradePeriodPublication() { }
    public static Result<GradePeriodPublication> Publish(Guid tenantId, Guid assignmentId, Guid? sectionId, Guid? technicalGroupId, Guid academicYearId,
        Guid policyId, string period, int version, Guid publisherId, string rosterFingerprint, int enrollmentCount,
        Guid? supersedesId)
    {
        if (tenantId == Guid.Empty || assignmentId == Guid.Empty || sectionId == Guid.Empty || technicalGroupId == Guid.Empty || sectionId.HasValue == technicalGroupId.HasValue || academicYearId == Guid.Empty || policyId == Guid.Empty || publisherId == Guid.Empty)
            return Result.Failure<GradePeriodPublication>(Error.Validation("GradePublication.InvalidIds", "Los identificadores de publicación son obligatorios."));
        if (version < 1 || enrollmentCount < 1 || !new[] { "P1", "P2", "P3", "P4" }.Contains(period) || string.IsNullOrEmpty(rosterFingerprint) || !Regex.IsMatch(rosterFingerprint, "^[a-f0-9]{64}$"))
            return Result.Failure<GradePeriodPublication>(Error.Validation("GradePublication.InvalidMetadata", "La versión, período, matrícula y huella de publicación deben ser válidos."));
        return Result.Success(new GradePeriodPublication
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            TeacherAssignmentId = assignmentId,
            SectionId = sectionId,
            TechnicalGroupId = technicalGroupId,
            AcademicYearId = academicYearId,
            EvaluationPolicyVersionId = policyId,
            PeriodCode = period,
            VersionNumber = version,
            PublishedByMembershipId = publisherId,
            PublishedAtUtc = DateTimeOffset.UtcNow,
            RosterFingerprint = rosterFingerprint,
            EnrollmentCount = enrollmentCount,
            SupersedesPublicationId = supersedesId
        });
    }
    public void Reopen() { IsCurrent = false; ReopenedAtUtc = DateTimeOffset.UtcNow; ReopenReason = null; MarkUpdated(); }
}

public sealed class PublishedGradeScore : TenantScopedEntity
{
    public Guid PublicationId { get; private set; }
    public Guid EnrollmentId { get; private set; }
    public decimal NumericScore { get; private set; }
    private PublishedGradeScore() { }
    public static Result<PublishedGradeScore> Capture(Guid tenantId, Guid publicationId, Guid enrollmentId, decimal score)
    {
        if (tenantId == Guid.Empty || publicationId == Guid.Empty || enrollmentId == Guid.Empty || score is < 0 or > 100 || decimal.Round(score, 2) != score)
            return Result.Failure<PublishedGradeScore>(Error.Validation("PublishedGradeScore.InvalidValue", "La publicación, matrícula y nota entre 0 y 100 son obligatorias."));
        return Result.Success(new PublishedGradeScore { Id = Guid.CreateVersion7(), TenantId = tenantId, PublicationId = publicationId, EnrollmentId = enrollmentId, NumericScore = score });
    }
}
