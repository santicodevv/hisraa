using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;
using System.Text.RegularExpressions;
namespace Knorooms.Modules.Modules.ReportCards.Domain;

public sealed class SectionFinalReview : TenantScopedEntity
{
    public Guid SectionId { get; private set; }
    public Guid EvaluationPolicyVersionId { get; private set; }
    public Guid TutorMembershipId { get; private set; }
    public string SourceFingerprint { get; private set; } = string.Empty;
    public Guid ApprovedByMembershipId { get; private set; }
    public DateTimeOffset ApprovedAtUtc { get; private set; }
    private SectionFinalReview() { }
    public static Result<SectionFinalReview> Approve(Guid tenantId, Guid sectionId, Guid policyId, Guid tutorMembershipId,
        string fingerprint, Guid approverId)
    {
        if (tenantId == Guid.Empty || sectionId == Guid.Empty || policyId == Guid.Empty || tutorMembershipId == Guid.Empty || approverId != tutorMembershipId || string.IsNullOrEmpty(fingerprint) || !Regex.IsMatch(fingerprint, "^[a-f0-9]{64}$"))
            return Result.Failure<SectionFinalReview>(Error.Validation("FinalReview.InvalidApproval", "La aprobación requiere tutor, sección, política y huella válidos."));
        return Result.Success(new SectionFinalReview
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            SectionId = sectionId,
            EvaluationPolicyVersionId = policyId,
            TutorMembershipId = tutorMembershipId,
            SourceFingerprint = fingerprint,
            ApprovedByMembershipId = approverId,
            ApprovedAtUtc = DateTimeOffset.UtcNow
        });
    }
}
