using FluentValidation;

namespace Hisraa.Api.Contracts;

public sealed record UpdateStudentRequest(
    string FirstName,
    string LastName,
    DateOnly BirthDate,
    string? SigerdExternalId = null,
    string? Sex = null,
    string? Nationality = null,
    string? BirthPlace = null,
    string? NationalIdNumber = null,
    string? BirthCertificateReference = null,
    string? Province = null,
    string? Municipality = null,
    string? Sector = null,
    string? StreetAddress = null);

public sealed record UpsertStudentHealthProfileRequest(
    string? BloodType = null,
    string? InsuranceProvider = null,
    string? InsurancePolicyNumber = null,
    string? Allergies = null,
    string? MedicalConditions = null,
    string? SpecialEducationalNeeds = null,
    string? EmergencyContactName = null,
    string? EmergencyContactRelationship = null,
    string? EmergencyContactPhone = null);

public sealed record UpdateGuardianRequest(
    string FullName,
    string? Email = null,
    string? PhoneNumber = null,
    string? NationalIdNumber = null,
    string? SecondaryPhoneNumber = null,
    string? Occupation = null,
    string? Workplace = null);

public sealed record UpdateGradeLevelRequest(
    string Stage,
    int OfficialGradeNumber,
    string Code,
    string DisplayName,
    string Cycle = "FirstCycle",
    string Modality = "General");

public sealed record UpdateSchoolSectionRequest(
    string Code,
    string Shift,
    int Capacity);

public sealed record UpdateSubjectRequest(
    string Code,
    string Name,
    bool IsTechnical = false);

public sealed record ChangeEnrollmentStatusRequest(
    string TargetStatus,
    string? Reason = null);

public sealed record UpsertDocumentRequirementRequest(
    string DocumentTypeCode,
    string DisplayName,
    string? Description = null,
    string Scope = "StudentPermanent",
    string AppliesToStage = "All",
    string AppliesToAdmissionType = "All",
    bool IsMandatory = true,
    bool IsActive = true);

public sealed record ReviewStudentDocumentRequest(
    string Decision,
    string? Notes = null,
    Guid? EnrollmentId = null,
    Guid? ExpectedRevision = null);

public sealed class UpdateStudentRequestValidator : AbstractValidator<UpdateStudentRequest>
{
    public UpdateStudentRequestValidator()
    {
        RuleFor(x => x.FirstName).NotEmpty().MinimumLength(2).MaximumLength(100);
        RuleFor(x => x.LastName).NotEmpty().MinimumLength(2).MaximumLength(100);
        RuleFor(x => x.BirthDate)
            .Must(d => d.Year >= 1995 && d <= DateOnly.FromDateTime(DateTime.UtcNow))
            .WithMessage("Indique una fecha de nacimiento válida.");
        RuleFor(x => x.SigerdExternalId).MaximumLength(64).When(x => !string.IsNullOrWhiteSpace(x.SigerdExternalId));
        RuleFor(x => x.NationalIdNumber).MaximumLength(32).When(x => !string.IsNullOrWhiteSpace(x.NationalIdNumber));
    }
}

public sealed class UpsertStudentHealthProfileRequestValidator : AbstractValidator<UpsertStudentHealthProfileRequest>
{
    public UpsertStudentHealthProfileRequestValidator()
    {
        RuleFor(x => x.BloodType).MaximumLength(8).When(x => !string.IsNullOrWhiteSpace(x.BloodType));
        RuleFor(x => x.InsuranceProvider).MaximumLength(80).When(x => !string.IsNullOrWhiteSpace(x.InsuranceProvider));
        RuleFor(x => x.Allergies).MaximumLength(500).When(x => !string.IsNullOrWhiteSpace(x.Allergies));
        RuleFor(x => x.MedicalConditions).MaximumLength(500).When(x => !string.IsNullOrWhiteSpace(x.MedicalConditions));
        RuleFor(x => x.SpecialEducationalNeeds).MaximumLength(500).When(x => !string.IsNullOrWhiteSpace(x.SpecialEducationalNeeds));
        RuleFor(x => x.EmergencyContactName).MaximumLength(120).When(x => !string.IsNullOrWhiteSpace(x.EmergencyContactName));
        RuleFor(x => x.EmergencyContactPhone).MaximumLength(32).When(x => !string.IsNullOrWhiteSpace(x.EmergencyContactPhone));
    }
}

public sealed class UpdateGuardianRequestValidator : AbstractValidator<UpdateGuardianRequest>
{
    public UpdateGuardianRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MinimumLength(3).MaximumLength(160);
        RuleFor(x => x.Email).EmailAddress().MaximumLength(254).When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.NationalIdNumber).MaximumLength(32).When(x => !string.IsNullOrWhiteSpace(x.NationalIdNumber));
        RuleFor(x => x.PhoneNumber).MaximumLength(32).When(x => !string.IsNullOrWhiteSpace(x.PhoneNumber));
        RuleFor(x => x.SecondaryPhoneNumber).MaximumLength(32).When(x => !string.IsNullOrWhiteSpace(x.SecondaryPhoneNumber));
    }
}

public sealed class UpdateGradeLevelRequestValidator : AbstractValidator<UpdateGradeLevelRequest>
{
    private static readonly string[] AllowedStages = ["EarlyChildhood", "Primary", "Secondary"];

    public UpdateGradeLevelRequestValidator()
    {
        RuleFor(x => x.Stage).NotEmpty().Must(s => AllowedStages.Contains(s, StringComparer.OrdinalIgnoreCase));
        RuleFor(x => x.OfficialGradeNumber).InclusiveBetween(1, 12);
        RuleFor(x => x.Code).NotEmpty().MaximumLength(32);
        RuleFor(x => x.DisplayName).NotEmpty().MinimumLength(3).MaximumLength(120);
    }
}

public sealed class UpdateSchoolSectionRequestValidator : AbstractValidator<UpdateSchoolSectionRequest>
{
    private static readonly string[] AllowedShifts = ["Morning", "Afternoon", "FullDay"];

    public UpdateSchoolSectionRequestValidator()
    {
        RuleFor(x => x.Code).NotEmpty().MaximumLength(16);
        RuleFor(x => x.Shift).NotEmpty().Must(s => AllowedShifts.Contains(s, StringComparer.OrdinalIgnoreCase));
        RuleFor(x => x.Capacity).InclusiveBetween(1, 120);
    }
}

public sealed class UpdateSubjectRequestValidator : AbstractValidator<UpdateSubjectRequest>
{
    public UpdateSubjectRequestValidator()
    {
        RuleFor(x => x.Code).NotEmpty().MaximumLength(32);
        RuleFor(x => x.Name).NotEmpty().MinimumLength(3).MaximumLength(120);
    }
}

public sealed class ChangeEnrollmentStatusRequestValidator : AbstractValidator<ChangeEnrollmentStatusRequest>
{
    public ChangeEnrollmentStatusRequestValidator()
    {
        RuleFor(x => x.TargetStatus).NotEmpty().MaximumLength(32);
        RuleFor(x => x.Reason).MaximumLength(300).When(x => !string.IsNullOrWhiteSpace(x.Reason));
    }
}

public sealed class UpsertDocumentRequirementRequestValidator : AbstractValidator<UpsertDocumentRequirementRequest>
{
    public UpsertDocumentRequirementRequestValidator()
    {
        RuleFor(x => x.DocumentTypeCode).NotEmpty().MaximumLength(48);
        RuleFor(x => x.DisplayName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.Description).MaximumLength(300).When(x => !string.IsNullOrWhiteSpace(x.Description));
    }
}

public sealed class ReviewStudentDocumentRequestValidator : AbstractValidator<ReviewStudentDocumentRequest>
{
    private static readonly string[] AllowedDecisions = ["Verify", "Reject", "Waive"];

    public ReviewStudentDocumentRequestValidator()
    {
        RuleFor(x => x.Decision)
            .NotEmpty()
            .Must(d => AllowedDecisions.Contains(d, StringComparer.OrdinalIgnoreCase))
            .WithMessage("Decisión inválida. Valores permitidos: Verify, Reject, Waive.");
        RuleFor(x => x.Notes).MaximumLength(300).When(x => !string.IsNullOrWhiteSpace(x.Notes));
    }
}
