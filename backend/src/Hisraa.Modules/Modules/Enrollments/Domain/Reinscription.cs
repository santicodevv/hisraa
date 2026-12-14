using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Enrollments.Domain;

public enum PromotionResult
{
    Promoted = 1,
    PendingRecovery = 2,
    Repeats = 3,
    Incomplete = 4,
    PromotedWithPending = 5
}

public enum ReinscriptionStatus
{
    Reinscribed = 1,
    NotReturning = 2
}

/// <summary>
/// Regla de promoción de fin de año editable por colegio (esquema escolar RD). Todas las asignaturas reprobadas van a
/// completiva y, si no aprueban, a extraordinaria. Si después quedan reprobadas hasta <see cref="MaxPendingSubjects"/>
/// (3 por defecto), el estudiante pasa de grado debiéndolas; si quedan más, repite. Las que debe se saldan el año
/// siguiente con un examen aparte: si reprueba alguno, repite el grado que esté cursando.
/// </summary>
public sealed class PromotionRule : TenantScopedEntity
{
    public const int DefaultMaxPendingSubjects = 3;

    public int MaxPendingSubjects { get; private set; } = DefaultMaxPendingSubjects;

    private PromotionRule()
    {
    }

    public static Result<PromotionRule> Create(Guid tenantId, int maxPendingSubjects)
    {
        if (tenantId == Guid.Empty)
        {
            return Result.Failure<PromotionRule>(Error.Validation("PromotionRule.InvalidTenant", "TenantId is required."));
        }

        var rule = new PromotionRule { Id = Guid.CreateVersion7(), TenantId = tenantId };
        var changed = rule.Change(maxPendingSubjects);
        return changed.IsFailure ? Result.Failure<PromotionRule>(changed.Error) : Result.Success(rule);
    }

    public Result Change(int maxPendingSubjects)
    {
        if (maxPendingSubjects is < 0 or > 20)
        {
            return Result.Failure(Error.Validation("PromotionRule.InvalidMaxPending",
                "El máximo de asignaturas pendientes para pasar de grado debe estar entre 0 y 20."));
        }

        MaxPendingSubjects = maxPendingSubjects;
        MarkUpdated();
        return Result.Success();
    }

    /// <summary>Resultado de fin de año con recuperaciones del año y exámenes de asignaturas pendientes del anterior.</summary>
    public static PromotionResult Evaluate(
        int incompleteSubjects,
        IReadOnlyCollection<RecoveryStatus> failedSubjectStatuses,
        IReadOnlyCollection<PendingSubjectStatus> carriedSubjectStatuses,
        int maxPendingSubjects)
    {
        if (carriedSubjectStatuses.Contains(PendingSubjectStatus.Failed))
        {
            return PromotionResult.Repeats;
        }

        if (incompleteSubjects > 0)
        {
            return PromotionResult.Incomplete;
        }

        var stillFailed = failedSubjectStatuses.Count(x => x == RecoveryStatus.Failed);
        if (stillFailed > maxPendingSubjects)
        {
            return PromotionResult.Repeats;
        }

        if (failedSubjectStatuses.Any(x => x is RecoveryStatus.PendingCompletive or RecoveryStatus.PendingExtraordinary)
            || carriedSubjectStatuses.Contains(PendingSubjectStatus.Pending))
        {
            return PromotionResult.PendingRecovery;
        }

        return stillFailed > 0 ? PromotionResult.PromotedWithPending : PromotionResult.Promoted;
    }
}

public enum PendingSubjectStatus
{
    Pending = 1,
    Passed = 2,
    Failed = 3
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
    /// <summary>Asignaturas que el estudiante debe y arrastra al año destino (solo con resultado PromotedWithPending).</summary>
    public List<Guid> PendingSubjectIds { get; private set; } = [];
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

    /// <summary>
    /// Actualiza la decisión guardada cuando cambia el resultado por una recuperación. Si el resultado final no
    /// fue corregido a mano, sigue al calculado y, al reinscribir, también el grado sugerido.
    /// </summary>
    public bool ApplyRecoveryOutcome(PromotionResult computed, Guid? suggestedGradeLevelId, int failedSubjectsCount, IReadOnlyList<Guid> pendingSubjectIds)
    {
        if (computed == PromotionResult.Incomplete
            || (computed == ComputedResult && (FinalResult != PromotionResult.PromotedWithPending || PendingSubjectIds.SequenceEqual(pendingSubjectIds))))
        {
            return false;
        }

        var followsComputed = FinalResult == ComputedResult;
        ComputedResult = computed;
        FailedSubjectsCount = Math.Max(0, failedSubjectsCount);
        if (followsComputed)
        {
            FinalResult = computed;
            PendingSubjectIds = computed == PromotionResult.PromotedWithPending ? pendingSubjectIds.Distinct().ToList() : [];
            if (Status == ReinscriptionStatus.Reinscribed && suggestedGradeLevelId is { } grade && grade != Guid.Empty)
            {
                TargetGradeLevelId = grade;
            }
        }

        MarkUpdated();
        return true;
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
        PendingSubjectIds = decision.FinalResult == PromotionResult.PromotedWithPending
            ? decision.PendingSubjectIds.Where(x => x != Guid.Empty).Distinct().ToList()
            : [];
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
    string? Notes,
    IReadOnlyList<Guid> PendingSubjectIds);

public enum RecoveryStatus
{
    PendingCompletive = 1,
    PendingExtraordinary = 2,
    Recovered = 3,
    Failed = 4,
    NotRequired = 5
}

/// <summary>
/// Recuperación de una asignatura reprobada al cierre del año (esquema MINERD):
/// completiva = 50 % nota final + 50 % examen; si no aprueba, extraordinaria = 30 % nota final + 70 % examen.
/// Si tampoco aprueba la extraordinaria, el estudiante repite el grado.
/// </summary>
public sealed class SubjectRecovery : TenantScopedEntity
{
    public const decimal CompletiveFinalWeight = 0.5m;
    public const decimal ExtraordinaryFinalWeight = 0.3m;

    public Guid EnrollmentId { get; private set; }

    public Guid SubjectId { get; private set; }

    public decimal? CompletiveScore { get; private set; }

    public decimal? ExtraordinaryScore { get; private set; }

    /// <summary>Examen del año siguiente para saldar la asignatura cuando el estudiante pasó de grado debiéndola.</summary>
    public decimal? PendingExamScore { get; private set; }

    public Guid RecordedByUserId { get; private set; }

    private SubjectRecovery()
    {
    }

    public static Result<SubjectRecovery> Create(Guid tenantId, Guid enrollmentId, Guid subjectId, Guid actorUserId)
    {
        if (tenantId == Guid.Empty || enrollmentId == Guid.Empty || subjectId == Guid.Empty || actorUserId == Guid.Empty)
        {
            return Result.Failure<SubjectRecovery>(Error.Validation("SubjectRecovery.InvalidData", "Faltan datos de la recuperación."));
        }

        return Result.Success(new SubjectRecovery
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            EnrollmentId = enrollmentId,
            SubjectId = subjectId,
            RecordedByUserId = actorUserId
        });
    }

    public Result Record(decimal? completiveScore, decimal? extraordinaryScore, decimal finalScore, decimal minPassingScore, Guid actorUserId)
    {
        if (completiveScore is < 0 or > 100 || extraordinaryScore is < 0 or > 100)
        {
            return Result.Failure(Error.Validation("SubjectRecovery.InvalidScore", "Las notas deben estar entre 0 y 100."));
        }

        if (extraordinaryScore.HasValue)
        {
            if (completiveScore is null)
            {
                return Result.Failure(Error.Validation("SubjectRecovery.CompletiveRequired", "Registra primero la completiva."));
            }

            if (Resolve(finalScore, completiveScore, null, minPassingScore).Status == RecoveryStatus.Recovered)
            {
                return Result.Failure(Error.Validation("SubjectRecovery.ExtraordinaryNotNeeded",
                    "La materia ya se aprobó en la completiva; no lleva extraordinaria."));
            }
        }

        CompletiveScore = completiveScore;
        ExtraordinaryScore = extraordinaryScore;
        RecordedByUserId = actorUserId;
        MarkUpdated();
        return Result.Success();
    }

    public Result RecordPendingExam(decimal? score, Guid actorUserId)
    {
        if (score is < 0 or > 100)
        {
            return Result.Failure(Error.Validation("SubjectRecovery.InvalidScore", "Las notas deben estar entre 0 y 100."));
        }

        PendingExamScore = score;
        RecordedByUserId = actorUserId;
        MarkUpdated();
        return Result.Success();
    }

    public static PendingSubjectStatus ResolvePendingExam(decimal? score, decimal minPassingScore) => score switch
    {
        null => PendingSubjectStatus.Pending,
        { } value when value >= minPassingScore => PendingSubjectStatus.Passed,
        _ => PendingSubjectStatus.Failed
    };

    public static (RecoveryStatus Status, decimal? Score) Resolve(decimal finalScore, decimal? completiveScore, decimal? extraordinaryScore, decimal minPassingScore)
    {
        if (completiveScore is not { } completive)
        {
            return (RecoveryStatus.PendingCompletive, null);
        }

        var completiveResult = Math.Round(finalScore * CompletiveFinalWeight + completive * (1 - CompletiveFinalWeight), 2, MidpointRounding.AwayFromZero);
        if (completiveResult >= minPassingScore)
        {
            return (RecoveryStatus.Recovered, completiveResult);
        }

        if (extraordinaryScore is not { } extraordinary)
        {
            return (RecoveryStatus.PendingExtraordinary, completiveResult);
        }

        var extraordinaryResult = Math.Round(finalScore * ExtraordinaryFinalWeight + extraordinary * (1 - ExtraordinaryFinalWeight), 2, MidpointRounding.AwayFromZero);
        return (extraordinaryResult >= minPassingScore ? RecoveryStatus.Recovered : RecoveryStatus.Failed, extraordinaryResult);
    }
}
