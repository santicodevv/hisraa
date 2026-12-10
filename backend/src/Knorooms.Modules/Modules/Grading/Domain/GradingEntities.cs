using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Grading.Domain;

public enum GradeWorkflowStatus
{
    Draft = 1,
    Submitted = 2,
    Approved = 3,
    Published = 4
}

/// <summary>
/// Política de evaluación versionada por año escolar y colegio.
/// Permite adaptar esquemas de evaluación sin inventar ni fijar en código reglas normativas del MINERD no validadas.
/// </summary>
public sealed class EvaluationPolicyVersion : TenantScopedEntity
{
    public Guid AcademicYearId { get; private set; }

    public string PolicyCode { get; private set; } = string.Empty;

    public int VersionNumber { get; private set; }

    public string Name { get; private set; } = string.Empty;

    public string RulesSpecificationJson { get; private set; } = "{}";

    public bool IsValidatedWithPilotSchool { get; private set; }

    private EvaluationPolicyVersion()
    {
    }

    public static Result<EvaluationPolicyVersion> Create(
        Guid tenantId,
        Guid academicYearId,
        string policyCode,
        int versionNumber,
        string name,
        string rulesSpecificationJson,
        bool isValidatedWithPilotSchool = false)
    {
        if (tenantId == Guid.Empty || academicYearId == Guid.Empty)
        {
            return Result.Failure<EvaluationPolicyVersion>(Error.Validation("EvaluationPolicy.InvalidIds", "TenantId y AcademicYearId son obligatorios."));
        }

        if (string.IsNullOrWhiteSpace(policyCode) || string.IsNullOrWhiteSpace(name) || versionNumber < 1)
        {
            return Result.Failure<EvaluationPolicyVersion>(Error.Validation("EvaluationPolicy.InvalidMetadata", "Código, nombre y número de versión (>= 1) son obligatorios."));
        }

        return Result.Success(new EvaluationPolicyVersion
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            AcademicYearId = academicYearId,
            PolicyCode = policyCode.Trim().ToUpperInvariant(),
            VersionNumber = versionNumber,
            Name = name.Trim(),
            RulesSpecificationJson = string.IsNullOrWhiteSpace(rulesSpecificationJson) ? "{}" : rulesSpecificationJson,
            IsValidatedWithPilotSchool = isValidatedWithPilotSchool
        });
    }
}

/// <summary>
/// Registro de calificación con trazabilidad de autoría, política versionada y motivo de corrección.
/// </summary>
public sealed class GradeEntry : TenantScopedEntity
{
    public Guid? TeacherAssignmentId { get; private set; }

    public Guid EnrollmentId { get; private set; }

    public Guid SubjectId { get; private set; }

    public Guid EvaluationPolicyVersionId { get; private set; }

    public string PeriodCode { get; private set; } = string.Empty;

    public decimal NumericScore { get; private set; }

    public GradeWorkflowStatus Status { get; private set; } = GradeWorkflowStatus.Draft;

    public Guid RecordedByMembershipId { get; private set; }

    public Guid? ApprovedByMembershipId { get; private set; }

    public string? CorrectionReason { get; private set; }

    private GradeEntry()
    {
    }

    public static Result<GradeEntry> RecordDraft(
        Guid tenantId,
        Guid enrollmentId,
        Guid subjectId,
        Guid evaluationPolicyVersionId,
        string periodCode,
        decimal numericScore,
        Guid recordedByMembershipId,
        Guid? teacherAssignmentId = null)
    {
        if (tenantId == Guid.Empty || enrollmentId == Guid.Empty || subjectId == Guid.Empty ||
            evaluationPolicyVersionId == Guid.Empty || recordedByMembershipId == Guid.Empty)
        {
            return Result.Failure<GradeEntry>(Error.Validation("GradeEntry.InvalidIds", "Todos los identificadores de calificación son obligatorios."));
        }

        if (string.IsNullOrWhiteSpace(periodCode))
        {
            return Result.Failure<GradeEntry>(Error.Validation("GradeEntry.InvalidPeriod", "El código de período (p. ej. P1) es obligatorio."));
        }

        if (numericScore is < 0 or > 100 || decimal.Round(numericScore, 2) != numericScore)
        {
            return Result.Failure<GradeEntry>(Error.Validation("GradeEntry.InvalidScore", "La calificación debe estar en el rango [0, 100]."));
        }

        return Result.Success(new GradeEntry
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            EnrollmentId = enrollmentId,
            SubjectId = subjectId,
            EvaluationPolicyVersionId = evaluationPolicyVersionId,
            PeriodCode = periodCode.Trim().ToUpperInvariant(),
            NumericScore = numericScore,
            Status = GradeWorkflowStatus.Draft,
            RecordedByMembershipId = recordedByMembershipId,
            TeacherAssignmentId = teacherAssignmentId
        });
    }

    public Result Approve(Guid approverMembershipId)
    {
        if (approverMembershipId == RecordedByMembershipId)
        {
            return Result.Failure(Error.Forbidden(
                "GradeEntry.SeparationOfDutiesViolation",
                "Separación de funciones: quien registra una calificación no puede aprobar su publicación."));
        }

        ApprovedByMembershipId = approverMembershipId;
        Status = GradeWorkflowStatus.Approved;
        MarkUpdated();
        return Result.Success();
    }

    public Result UpdateScore(
        decimal numericScore,
        Guid recordedByMembershipId,
        string? correctionReason = null)
    {
        if (recordedByMembershipId != RecordedByMembershipId)
            return Result.Failure(Error.Forbidden("GradeEntry.OwnerMismatch", "No puedes apropiarte de calificaciones registradas por otro docente."));
        if (Status == GradeWorkflowStatus.Published)
            return Result.Failure(Error.Conflict("GradeEntry.AlreadyPublished", "Reabre explícitamente el período con un motivo antes de corregirlo."));

        if (recordedByMembershipId == Guid.Empty)
        {
            return Result.Failure(Error.Validation(
                "GradeEntry.InvalidRecorder",
                "Se requiere la membresía institucional que registra o corrige la calificación."));
        }

        if (numericScore is < 0 or > 100 || decimal.Round(numericScore, 2) != numericScore)
        {
            return Result.Failure(Error.Validation(
                "GradeEntry.InvalidScore",
                "La calificación debe estar en el rango [0, 100]."));
        }

        var requiresCorrectionReason =
            (Status is GradeWorkflowStatus.Approved or GradeWorkflowStatus.Published) &&
            NumericScore != numericScore;

        if (requiresCorrectionReason &&
            (string.IsNullOrWhiteSpace(correctionReason) || correctionReason.Trim().Length < 5))
        {
            return Result.Failure(Error.Validation(
                "GradeEntry.CorrectionReasonRequired",
                "Modificar una calificación aprobada o publicada exige un motivo de corrección de al menos 5 caracteres."));
        }

        NumericScore = numericScore;
        if (!string.IsNullOrWhiteSpace(correctionReason))
        {
            CorrectionReason = correctionReason.Trim();
        }

        if (requiresCorrectionReason)
        {
            Status = GradeWorkflowStatus.Draft;
            ApprovedByMembershipId = null;
        }

        MarkUpdated();
        return Result.Success();
    }

    public Result BindDraftPolicy(Guid policyId)
    {
        if (policyId == Guid.Empty) return Result.Failure(Error.Validation("GradeEntry.InvalidPolicy", "Selecciona una política válida."));
        if (Status == GradeWorkflowStatus.Published) return Result.Failure(Error.Conflict("GradeEntry.AlreadyPublished", "Reabre el período antes de cambiar su política."));
        EvaluationPolicyVersionId = policyId;
        return Result.Success();
    }

    public void ReopenForCorrection(string reason)
    {
        Status = GradeWorkflowStatus.Draft;
        ApprovedByMembershipId = null;
        CorrectionReason = reason.Trim();
        MarkUpdated();
    }

    public Result Submit()
    {
        if (Status == GradeWorkflowStatus.Published)
        {
            return Result.Failure(Error.Conflict(
                "GradeEntry.AlreadyPublished",
                "No se puede reenviar a revisión una calificación ya publicada sin registrar una corrección."));
        }

        Status = GradeWorkflowStatus.Submitted;
        MarkUpdated();
        return Result.Success();
    }

    public void MarkPublished()
    {
        Status = GradeWorkflowStatus.Published;
        MarkUpdated();
    }
}
