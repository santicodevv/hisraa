using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Enrollments.Domain;

/// <summary>
/// Intento del examen de una asignatura que el estudiante debe del año anterior. El intento 1 se crea al registrar la
/// primera nota; los siguientes solo los abre la administración, con un motivo, después de un intento reprobado.
/// </summary>
public sealed class PendingExamAttempt : TenantScopedEntity
{
    public const int MaxReasonLength = 300;

    /// <summary>Matrícula del año en que se reprobó la asignatura (la del grado de origen).</summary>
    public Guid SourceEnrollmentId { get; private set; }

    public Guid SubjectId { get; private set; }

    public int Number { get; private set; }

    public decimal? Score { get; private set; }

    public Guid? RecordedByUserId { get; private set; }

    public DateTimeOffset? RecordedAt { get; private set; }

    /// <summary>Quién abrió esta nueva oportunidad (solo intentos 2 en adelante).</summary>
    public Guid? GrantedByUserId { get; private set; }

    public string? GrantReason { get; private set; }

    private PendingExamAttempt()
    {
    }

    public static Result<PendingExamAttempt> CreateFirst(Guid tenantId, Guid sourceEnrollmentId, Guid subjectId) =>
        Create(tenantId, sourceEnrollmentId, subjectId, 1, null, null);

    /// <summary>Nueva oportunidad: solo después de un intento reprobado y con motivo.</summary>
    public static Result<PendingExamAttempt> CreateRetry(Guid tenantId, PendingExamAttempt previous, decimal minPassingScore, Guid grantedByUserId, string reason)
    {
        if (previous.Score is not { } score || score >= minPassingScore)
        {
            return Result.Failure<PendingExamAttempt>(Error.Conflict("PendingExam.RetryNotAllowed",
                "Solo se puede dar otra oportunidad después de un examen reprobado."));
        }

        var trimmed = reason?.Trim() ?? string.Empty;
        if (trimmed.Length is < 3 or > MaxReasonLength)
        {
            return Result.Failure<PendingExamAttempt>(Error.Validation("PendingExam.ReasonRequired",
                $"Escribe el motivo de la nueva oportunidad (3 a {MaxReasonLength} caracteres)."));
        }

        return Create(tenantId, previous.SourceEnrollmentId, previous.SubjectId, previous.Number + 1, grantedByUserId, trimmed);
    }

    private static Result<PendingExamAttempt> Create(Guid tenantId, Guid sourceEnrollmentId, Guid subjectId, int number, Guid? grantedBy, string? reason)
    {
        if (tenantId == Guid.Empty || sourceEnrollmentId == Guid.Empty || subjectId == Guid.Empty || number < 1)
        {
            return Result.Failure<PendingExamAttempt>(Error.Validation("PendingExam.InvalidData", "Faltan datos del examen."));
        }

        return Result.Success(new PendingExamAttempt
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            SourceEnrollmentId = sourceEnrollmentId,
            SubjectId = subjectId,
            Number = number,
            GrantedByUserId = grantedBy,
            GrantReason = reason
        });
    }

    public Result Record(decimal? score, Guid actorUserId)
    {
        if (score is < 0 or > 100)
        {
            return Result.Failure(Error.Validation("PendingExam.InvalidScore", "La nota del examen debe estar entre 0 y 100."));
        }

        Score = score;
        RecordedByUserId = score.HasValue ? actorUserId : null;
        RecordedAt = score.HasValue ? DateTimeOffset.UtcNow : null;
        MarkUpdated();
        return Result.Success();
    }

    /// <summary>
    /// Estado de la asignatura con sus intentos: aprobada si algún intento aprobó; pendiente si no hay intentos o el
    /// último no tiene nota; reprobada si el último intento reprobó y nadie abrió otra oportunidad.
    /// </summary>
    public static PendingSubjectStatus Resolve(IEnumerable<PendingExamAttempt> attempts, decimal minPassingScore)
    {
        var ordered = attempts.OrderBy(x => x.Number).ToList();
        if (ordered.Any(x => x.Score >= minPassingScore))
        {
            return PendingSubjectStatus.Passed;
        }

        return ordered.Count == 0 || ordered[^1].Score is null ? PendingSubjectStatus.Pending : PendingSubjectStatus.Failed;
    }
}
