using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Enrollments.Domain;

public enum PromotionResult
{
    Promoted = 1,
    PendingRecovery = 2,
    Repeats = 3,
    Incomplete = 4
}

public enum ReinscriptionStatus
{
    Reinscribed = 1,
    NotReturning = 2
}

/// <summary>
/// Regla de promoción de fin de año editable por colegio. Por defecto: 3 o más asignaturas reprobadas = repite;
/// de 1 a (umbral − 1) = pendiente de recuperación. El mínimo aprobatorio viene de la política de evaluación del año.
/// </summary>
public sealed class PromotionRule : TenantScopedEntity
{
    public const int DefaultRepeatThreshold = 3;

    public int RepeatThreshold { get; private set; } = DefaultRepeatThreshold;

    private PromotionRule()
    {
    }

    public static Result<PromotionRule> Create(Guid tenantId, int repeatThreshold)
    {
        if (tenantId == Guid.Empty)
        {
            return Result.Failure<PromotionRule>(Error.Validation("PromotionRule.InvalidTenant", "TenantId is required."));
        }

        var rule = new PromotionRule { Id = Guid.CreateVersion7(), TenantId = tenantId };
        var changed = rule.Change(repeatThreshold);
        return changed.IsFailure ? Result.Failure<PromotionRule>(changed.Error) : Result.Success(rule);
    }

    public Result Change(int repeatThreshold)
    {
        if (repeatThreshold is < 1 or > 20)
        {
            return Result.Failure(Error.Validation("PromotionRule.InvalidThreshold", "El número de asignaturas reprobadas para repetir debe estar entre 1 y 20."));
        }

        RepeatThreshold = repeatThreshold;
        MarkUpdated();
        return Result.Success();
    }

    public static PromotionResult Evaluate(int failedSubjects, int incompleteSubjects, int repeatThreshold)
    {
        if (failedSubjects >= repeatThreshold)
        {
            return PromotionResult.Repeats;
        }

        if (incompleteSubjects > 0)
        {
            return PromotionResult.Incomplete;
        }

        return failedSubjects > 0 ? PromotionResult.PendingRecovery : PromotionResult.Promoted;
    }
}

/// <summary>
/// Reinscripción anual de un estudiante que ya estaba en el colegio: confirma si regresa, con qué resultado de
/// promoción y a qué grado irá. La ubicación en sección (fase 4) se hace después sobre las reinscritas.
/// </summary>
public sealed class StudentReinscription : TenantScopedEntity
{
    public Guid StudentId { get; private set; }
    public Guid SourceEnrollmentId { get; private set; }
    public Guid TargetAcademicYearId { get; private set; }
    public Guid? TargetGradeLevelId { get; private set; }
    public ReinscriptionStatus Status { get; private set; }
    public PromotionResult ComputedResult { get; private set; }
    public PromotionResult FinalResult { get; private set; }
    public int FailedSubjectsCount { get; private set; }
    public List<Guid> ReceivedRequirementIds { get; private set; } = [];
    public string? Notes { get; private set; }
    public Guid DecidedByUserId { get; private set; }

    private StudentReinscription()
    {
    }

    public static Result<StudentReinscription> Create(Guid tenantId, Guid studentId, Guid sourceEnrollmentId, Guid targetAcademicYearId,
        ReinscriptionDecision decision, Guid actorUserId)
    {
        if (tenantId == Guid.Empty || studentId == Guid.Empty || sourceEnrollmentId == Guid.Empty || targetAcademicYearId == Guid.Empty || actorUserId == Guid.Empty)
        {
            return Result.Failure<StudentReinscription>(Error.Validation("Reinscription.InvalidIds", "Estudiante, matrícula de origen y año destino son obligatorios."));
        }

        var reinscription = new StudentReinscription
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            StudentId = studentId,
            SourceEnrollmentId = sourceEnrollmentId
        };
        var applied = reinscription.Apply(targetAcademicYearId, decision, actorUserId);
        return applied.IsFailure ? Result.Failure<StudentReinscription>(applied.Error) : Result.Success(reinscription);
    }

    public Result Change(Guid targetAcademicYearId, ReinscriptionDecision decision, Guid actorUserId)
    {
        var applied = Apply(targetAcademicYearId, decision, actorUserId);
        if (applied.IsSuccess)
        {
            MarkUpdated();
        }

        return applied;
    }

    private Result Apply(Guid targetAcademicYearId, ReinscriptionDecision decision, Guid actorUserId)
    {
        if (decision.Status == ReinscriptionStatus.Reinscribed)
        {
            if (decision.TargetGradeLevelId is null || decision.TargetGradeLevelId == Guid.Empty)
            {
                return Result.Failure(Error.Validation("Reinscription.GradeRequired", "Indica el grado al que se reinscribe el estudiante."));
            }

            if (decision.FinalResult == PromotionResult.Incomplete)
            {
                return Result.Failure(Error.Validation("Reinscription.ResultRequired",
                    "Las notas están incompletas: indica si el estudiante es promovido, queda pendiente o repite."));
            }
        }

        TargetAcademicYearId = targetAcademicYearId;
        Status = decision.Status;
        TargetGradeLevelId = decision.Status == ReinscriptionStatus.Reinscribed ? decision.TargetGradeLevelId : null;
        ComputedResult = decision.ComputedResult;
        FinalResult = decision.FinalResult;
        FailedSubjectsCount = Math.Max(0, decision.FailedSubjectsCount);
        ReceivedRequirementIds = decision.ReceivedRequirementIds.Where(x => x != Guid.Empty).Distinct().ToList();
        Notes = string.IsNullOrWhiteSpace(decision.Notes) ? null : decision.Notes.Trim()[..Math.Min(decision.Notes.Trim().Length, 1000)];
        DecidedByUserId = actorUserId;
        return Result.Success();
    }
}

public sealed record ReinscriptionDecision(
    ReinscriptionStatus Status,
    Guid? TargetGradeLevelId,
    PromotionResult ComputedResult,
    PromotionResult FinalResult,
    int FailedSubjectsCount,
    IReadOnlyList<Guid> ReceivedRequirementIds,
    string? Notes);
