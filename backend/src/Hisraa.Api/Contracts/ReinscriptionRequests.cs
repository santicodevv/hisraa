using FluentValidation;

namespace Hisraa.Api.Contracts;

public sealed record UpdatePromotionRuleRequest(
    int MaxPendingSubjects,
    bool AllowPendingSubjects = true,
    bool UseSpecialEvaluation = false,
    bool TechnicalFailureRepeats = false);

public sealed record SetPromotionDecisionRequest(string Result, string? Note = null);

public sealed class SetPromotionDecisionRequestValidator : AbstractValidator<SetPromotionDecisionRequest>
{
    private static readonly string[] Results = ["Promoted", "PromotedWithPending", "SpecialEvaluation", "Repeats"];

    public SetPromotionDecisionRequestValidator()
    {
        RuleFor(x => x.Result).Must(r => r is not null && Results.Contains(r, StringComparer.OrdinalIgnoreCase))
            .WithMessage("Resultado de promoción no válido.");
        RuleFor(x => x.Note).MaximumLength(500).WithMessage("La nota no puede superar 500 caracteres.");
    }
}

public sealed record ReinscriptionItemRequest(
    Guid SourceEnrollmentId,
    string Status,
    string? FinalResult = null,
    Guid? TargetGradeLevelId = null,
    IReadOnlyList<Guid>? ReceivedRequirementIds = null,
    string? Notes = null);

public sealed record SaveReinscriptionsRequest(Guid SourceAcademicYearId, Guid TargetAcademicYearId, IReadOnlyList<ReinscriptionItemRequest> Items);

public sealed class UpdatePromotionRuleRequestValidator : AbstractValidator<UpdatePromotionRuleRequest>
{
    public UpdatePromotionRuleRequestValidator()
    {
        RuleFor(x => x.MaxPendingSubjects).InclusiveBetween(0, 20)
            .WithMessage("El máximo de asignaturas pendientes para pasar de grado debe estar entre 0 y 20.");
    }
}

public sealed class SaveReinscriptionsRequestValidator : AbstractValidator<SaveReinscriptionsRequest>
{
    private static readonly string[] Statuses = ["Reinscribed", "NotReturning"];
    private static readonly string[] Results = ["Promoted", "PendingRecovery", "Repeats", "Incomplete", "PromotedWithPending", "SpecialEvaluation"];

    public SaveReinscriptionsRequestValidator()
    {
        RuleFor(x => x.SourceAcademicYearId).NotEmpty().WithMessage("Selecciona el año de origen.");
        RuleFor(x => x.TargetAcademicYearId).NotEmpty().WithMessage("Selecciona el año destino.");
        RuleFor(x => x.Items).NotEmpty().WithMessage("Selecciona al menos un estudiante.")
            .Must(items => items is null || items.Count <= 1000).WithMessage("Máximo 1000 estudiantes por guardado.");
        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(x => x.SourceEnrollmentId).NotEmpty();
            item.RuleFor(x => x.Status).Must(s => Statuses.Contains(s, StringComparer.OrdinalIgnoreCase))
                .WithMessage("Estado de reinscripción no válido.");
            item.RuleFor(x => x.FinalResult).Must(r => r is null || Results.Contains(r, StringComparer.OrdinalIgnoreCase))
                .WithMessage("Resultado de promoción no válido.");
            item.RuleFor(x => x.Notes).MaximumLength(1000);
            item.RuleFor(x => x.ReceivedRequirementIds).Must(ids => ids is null || ids.Count <= 50);
        });
    }
}

public sealed record RecordSubjectRecoveryRequest(
    Guid SourceAcademicYearId,
    Guid SourceEnrollmentId,
    Guid SubjectId,
    decimal? CompletiveScore,
    decimal? ExtraordinaryScore);

public sealed class RecordSubjectRecoveryRequestValidator : AbstractValidator<RecordSubjectRecoveryRequest>
{
    public RecordSubjectRecoveryRequestValidator()
    {
        RuleFor(x => x.SourceAcademicYearId).NotEmpty().WithMessage("Selecciona el año escolar.");
        RuleFor(x => x.SourceEnrollmentId).NotEmpty().WithMessage("Selecciona el estudiante.");
        RuleFor(x => x.SubjectId).NotEmpty().WithMessage("Selecciona la materia.");
        RuleFor(x => x.CompletiveScore).InclusiveBetween(0, 100).When(x => x.CompletiveScore.HasValue)
            .WithMessage("La completiva debe estar entre 0 y 100.");
        RuleFor(x => x.ExtraordinaryScore).InclusiveBetween(0, 100).When(x => x.ExtraordinaryScore.HasValue)
            .WithMessage("La extraordinaria debe estar entre 0 y 100.");
    }
}

public sealed record RecordCourseRecoveryRequest(decimal? CompletiveScore, decimal? ExtraordinaryScore);

public sealed class RecordCourseRecoveryRequestValidator : AbstractValidator<RecordCourseRecoveryRequest>
{
    public RecordCourseRecoveryRequestValidator()
    {
        RuleFor(x => x.CompletiveScore).InclusiveBetween(0, 100).When(x => x.CompletiveScore.HasValue)
            .WithMessage("La completiva debe estar entre 0 y 100.");
        RuleFor(x => x.ExtraordinaryScore).InclusiveBetween(0, 100).When(x => x.ExtraordinaryScore.HasValue)
            .WithMessage("La extraordinaria debe estar entre 0 y 100.");
    }
}

public sealed record RecordPendingExamRequest(Guid SourceEnrollmentId, Guid SubjectId, decimal? ExamScore);

public sealed record GrantPendingExamRetryRequest(Guid SourceEnrollmentId, Guid SubjectId, string Reason);

public sealed class GrantPendingExamRetryRequestValidator : AbstractValidator<GrantPendingExamRetryRequest>
{
    public GrantPendingExamRetryRequestValidator()
    {
        RuleFor(x => x.SourceEnrollmentId).NotEmpty().WithMessage("Selecciona el estudiante.");
        RuleFor(x => x.SubjectId).NotEmpty().WithMessage("Selecciona la asignatura.");
        RuleFor(x => x.Reason).NotEmpty().WithMessage("Escribe el motivo de la nueva oportunidad.")
            .MinimumLength(3).MaximumLength(300);
    }
}

public sealed class RecordPendingExamRequestValidator : AbstractValidator<RecordPendingExamRequest>
{
    public RecordPendingExamRequestValidator()
    {
        RuleFor(x => x.SourceEnrollmentId).NotEmpty().WithMessage("Selecciona el estudiante.");
        RuleFor(x => x.SubjectId).NotEmpty().WithMessage("Selecciona la asignatura.");
        RuleFor(x => x.ExamScore).InclusiveBetween(0, 100).When(x => x.ExamScore.HasValue)
            .WithMessage("La nota del examen debe estar entre 0 y 100.");
    }
}
