using FluentValidation;

namespace Hisraa.Api.Contracts;

public sealed record PublishGradePeriodRequest(Guid EvaluationPolicyVersionId);
public sealed record ReopenGradePeriodRequest(string Reason);
public sealed record AssignSectionTutorRequest(Guid TeacherMembershipId);
public sealed record ApproveSectionFinalRequest(Guid SectionId, string SourceFingerprint);
public sealed record PublishSectionFinalRequest(Guid SectionId, string SourceFingerprint, string? CorrectionReason = null);
public sealed record SaveReportCardObservationRequest(string PeriodCode, string? Text);

public sealed class PublishGradePeriodRequestValidator : AbstractValidator<PublishGradePeriodRequest>
{
    public PublishGradePeriodRequestValidator() => RuleFor(x => x.EvaluationPolicyVersionId)
        .NotEmpty().WithMessage("Selecciona la política vigente para publicar.");
}

public sealed class ReopenGradePeriodRequestValidator : AbstractValidator<ReopenGradePeriodRequest>
{
    public ReopenGradePeriodRequestValidator()
    {
        RuleFor(x => x.Reason).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Indica el motivo de la corrección.")
            .Must(x => x.Trim().Length >= 5).WithMessage("El motivo debe tener al menos 5 caracteres.")
            .MaximumLength(400).WithMessage("El motivo no puede exceder 400 caracteres.");
    }
}

public sealed class AssignSectionTutorRequestValidator : AbstractValidator<AssignSectionTutorRequest>
{
    public AssignSectionTutorRequestValidator() => RuleFor(x => x.TeacherMembershipId)
        .NotEmpty().WithMessage("Selecciona un docente activo.");
}

public sealed class ApproveSectionFinalRequestValidator : AbstractValidator<ApproveSectionFinalRequest>
{
    public ApproveSectionFinalRequestValidator()
    {
        RuleFor(x => x.SectionId).NotEmpty().WithMessage("Selecciona la sección que vas a revisar.");
        RuleFor(x => x.SourceFingerprint).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Actualiza la revisión final antes de aprobar.")
            .Matches("^[a-f0-9]{64}$").WithMessage("Actualiza la revisión final antes de aprobar.");
    }
}

public sealed class PublishSectionFinalRequestValidator : AbstractValidator<PublishSectionFinalRequest>
{
    public PublishSectionFinalRequestValidator()
    {
        RuleFor(x => x.SectionId).NotEmpty().WithMessage("Selecciona la sección que vas a publicar.");
        RuleFor(x => x.SourceFingerprint).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Actualiza la revisión final antes de publicar.")
            .Matches("^[a-f0-9]{64}$").WithMessage("Actualiza la revisión final antes de publicar.");
        RuleFor(x => x.CorrectionReason).MaximumLength(400)
            .WithMessage("El motivo de rectificación no puede exceder 400 caracteres.");
    }
}

public sealed class SaveReportCardObservationRequestValidator : AbstractValidator<SaveReportCardObservationRequest>
{
    public SaveReportCardObservationRequestValidator()
    {
        RuleFor(x => x.PeriodCode).NotEmpty().Must(x => x is "P1" or "P2" or "P3" or "P4" or "FINAL")
            .WithMessage("El período debe ser P1, P2, P3, P4 o FINAL.");
        RuleFor(x => x.Text).MaximumLength(400).WithMessage("La observación no puede exceder 400 caracteres.");
    }
}
