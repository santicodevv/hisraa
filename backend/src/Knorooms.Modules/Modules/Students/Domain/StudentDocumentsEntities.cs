using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Students.Domain;

public enum DocumentScope
{
    StudentPermanent = 1,
    AnnualEnrollment = 2
}

public enum DocumentSubmissionStatus
{
    Pending = 1,
    Uploaded = 2,
    Verified = 3,
    Rejected = 4,
    Waived = 5
}

/// <summary>
/// Catálogo configurable por colegio de requisitos documentales para expediente e inscripción (MINERD/RD).
/// </summary>
public sealed class EnrollmentDocumentRequirement : TenantScopedEntity
{
    public string DocumentTypeCode { get; private set; } = string.Empty;

    public string DisplayName { get; private set; } = string.Empty;

    public string? Description { get; private set; }

    public DocumentScope Scope { get; private set; } = DocumentScope.StudentPermanent;

    /// <summary>All | EarlyChildhood | Primary | Secondary</summary>
    public string AppliesToStage { get; private set; } = "All";

    /// <summary>All | NewAdmission | Returning | Transfer</summary>
    public string AppliesToAdmissionType { get; private set; } = "All";

    public bool IsMandatory { get; private set; } = true;

    public bool IsActive { get; private set; } = true;

    private EnrollmentDocumentRequirement()
    {
    }

    public static Result<EnrollmentDocumentRequirement> Create(
        Guid tenantId,
        string documentTypeCode,
        string displayName,
        string? description,
        DocumentScope scope,
        string appliesToStage = "All",
        string appliesToAdmissionType = "All",
        bool isMandatory = true)
    {
        if (tenantId == Guid.Empty)
        {
            return Result.Failure<EnrollmentDocumentRequirement>(
                Error.Validation("DocumentRequirement.InvalidTenant", "TenantId es obligatorio."));
        }

        if (string.IsNullOrWhiteSpace(documentTypeCode) || documentTypeCode.Trim().Length > 48)
        {
            return Result.Failure<EnrollmentDocumentRequirement>(
                Error.Validation("DocumentRequirement.InvalidCode", "El código del requisito es obligatorio (máx. 48 caracteres)."));
        }

        if (string.IsNullOrWhiteSpace(displayName) || displayName.Trim().Length > 120)
        {
            return Result.Failure<EnrollmentDocumentRequirement>(
                Error.Validation("DocumentRequirement.InvalidName", "El nombre del requisito es obligatorio (máx. 120 caracteres)."));
        }

        return Result.Success(new EnrollmentDocumentRequirement
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            DocumentTypeCode = documentTypeCode.Trim().ToUpperInvariant(),
            DisplayName = displayName.Trim(),
            Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim(),
            Scope = scope,
            AppliesToStage = NormalizeFilter(appliesToStage, ["All", "EarlyChildhood", "Primary", "Secondary"]),
            AppliesToAdmissionType = NormalizeFilter(appliesToAdmissionType, ["All", "NewAdmission", "Returning", "Transfer"]),
            IsMandatory = isMandatory,
            IsActive = true
        });
    }

    public Result Update(
        string displayName,
        string? description,
        DocumentScope scope,
        string appliesToStage,
        string appliesToAdmissionType,
        bool isMandatory,
        bool isActive)
    {
        if (string.IsNullOrWhiteSpace(displayName) || displayName.Trim().Length > 120)
        {
            return Result.Failure(Error.Validation("DocumentRequirement.InvalidName", "El nombre del requisito es obligatorio."));
        }

        DisplayName = displayName.Trim();
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        Scope = scope;
        AppliesToStage = NormalizeFilter(appliesToStage, ["All", "EarlyChildhood", "Primary", "Secondary"]);
        AppliesToAdmissionType = NormalizeFilter(appliesToAdmissionType, ["All", "NewAdmission", "Returning", "Transfer"]);
        IsMandatory = isMandatory;
        IsActive = isActive;
        MarkUpdated();
        return Result.Success();
    }

    public static IReadOnlyList<EnrollmentDocumentRequirement> CreateDefaultDominicanCatalog(Guid tenantId)
    {
        return
        [
            Create(tenantId, "BIRTH_CERTIFICATE", "Acta de nacimiento", "Acta de nacimiento original o copia legible certificada.", DocumentScope.StudentPermanent, "All", "All", true).Value,
            Create(tenantId, "MEDICAL_CERTIFICATE", "Certificado médico", "Evaluación médica vigente para el año escolar.", DocumentScope.AnnualEnrollment, "All", "All", true).Value,
            Create(tenantId, "VACCINATION_CARD", "Tarjeta de vacunación", "Esquema de vacunación actualizado (Inicial y Primaria).", DocumentScope.StudentPermanent, "Primary", "All", true).Value,
            Create(tenantId, "STUDENT_PHOTO_2X2", "Fotografía 2x2", "Foto reciente del estudiante para expediente y carné.", DocumentScope.StudentPermanent, "All", "All", true).Value,
            Create(tenantId, "PREVIOUS_GRADE_RECORD", "Récord de notas / Certificado de estudios", "Boletín o certificación del último grado cursado.", DocumentScope.AnnualEnrollment, "All", "Transfer", true).Value,
            Create(tenantId, "GOOD_STANDING_LETTER", "Carta de saldo y buena conducta", "Emitida por el centro educativo de procedencia.", DocumentScope.AnnualEnrollment, "All", "Transfer", false).Value
        ];
    }

    private static string NormalizeFilter(string? value, string[] allowed)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return "All";
        }

        var match = allowed.FirstOrDefault(a => string.Equals(a, value.Trim(), StringComparison.OrdinalIgnoreCase));
        return match ?? "All";
    }
}

/// <summary>
/// Entrega y revisión de un documento del estudiante o de su matrícula anual.
/// </summary>
public sealed class StudentDocumentSubmission : TenantScopedEntity
{
    public Guid StudentId { get; private set; }

    public Guid? EnrollmentId { get; private set; }

    public Guid RequirementId { get; private set; }

    public Guid? StoredFileId { get; private set; }

    public DocumentSubmissionStatus Status { get; private set; } = DocumentSubmissionStatus.Pending;

    public Guid Revision { get; private set; }

    public Guid? ReviewedByUserId { get; private set; }

    public DateTimeOffset? ReviewedAtUtc { get; private set; }

    public string? ReviewNotes { get; private set; }

    public DateOnly? ExpiresAtDate { get; private set; }

    private StudentDocumentSubmission()
    {
    }

    public static Result<StudentDocumentSubmission> CreateUploaded(
        Guid tenantId,
        Guid studentId,
        Guid? enrollmentId,
        Guid requirementId,
        Guid storedFileId,
        DateOnly? expiresAtDate = null)
    {
        if (tenantId == Guid.Empty || studentId == Guid.Empty || requirementId == Guid.Empty || storedFileId == Guid.Empty)
        {
            return Result.Failure<StudentDocumentSubmission>(
                Error.Validation("StudentDocument.InvalidIds", "TenantId, StudentId, RequirementId y StoredFileId son obligatorios."));
        }

        return Result.Success(new StudentDocumentSubmission
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            StudentId = studentId,
            EnrollmentId = enrollmentId,
            RequirementId = requirementId,
            StoredFileId = storedFileId,
            Status = DocumentSubmissionStatus.Uploaded,
            Revision = Guid.CreateVersion7(),
            ExpiresAtDate = expiresAtDate
        });
    }

    public static Result<StudentDocumentSubmission> CreateWaived(
        Guid tenantId,
        Guid studentId,
        Guid? enrollmentId,
        Guid requirementId,
        Guid reviewerUserId,
        string? notes)
    {
        if (tenantId == Guid.Empty || studentId == Guid.Empty || requirementId == Guid.Empty || reviewerUserId == Guid.Empty)
        {
            return Result.Failure<StudentDocumentSubmission>(
                Error.Validation("StudentDocument.InvalidIds", "Identificadores obligatorios faltantes."));
        }

        return Result.Success(new StudentDocumentSubmission
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            StudentId = studentId,
            EnrollmentId = enrollmentId,
            RequirementId = requirementId,
            StoredFileId = null,
            Status = DocumentSubmissionStatus.Waived,
            Revision = Guid.CreateVersion7(),
            ReviewedByUserId = reviewerUserId,
            ReviewedAtUtc = DateTimeOffset.UtcNow,
            ReviewNotes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim()
        });
    }

    public void ReplaceFile(Guid newStoredFileId, DateOnly? expiresAtDate = null)
    {
        StoredFileId = newStoredFileId;
        Status = DocumentSubmissionStatus.Uploaded;
        ReviewedByUserId = null;
        ReviewedAtUtc = null;
        ReviewNotes = null;
        ExpiresAtDate = expiresAtDate;
        Revision = Guid.CreateVersion7();
        MarkUpdated();
    }

    public Result Verify(Guid reviewerUserId, string? notes)
    {
        if (StoredFileId is null)
        {
            return Result.Failure(Error.Validation("StudentDocument.NoFile", "No se puede verificar un documento sin archivo cargado."));
        }

        Status = DocumentSubmissionStatus.Verified;
        ReviewedByUserId = reviewerUserId;
        ReviewedAtUtc = DateTimeOffset.UtcNow;
        ReviewNotes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
        Revision = Guid.CreateVersion7();
        MarkUpdated();
        return Result.Success();
    }

    public Result Reject(Guid reviewerUserId, string? notes)
    {
        if (string.IsNullOrWhiteSpace(notes))
        {
            return Result.Failure(Error.Validation("StudentDocument.RejectReasonRequired", "Debe indicar el motivo del rechazo."));
        }

        Status = DocumentSubmissionStatus.Rejected;
        ReviewedByUserId = reviewerUserId;
        ReviewedAtUtc = DateTimeOffset.UtcNow;
        ReviewNotes = notes.Trim();
        Revision = Guid.CreateVersion7();
        MarkUpdated();
        return Result.Success();
    }

    public Result Waive(Guid reviewerUserId, string? notes)
    {
        Status = DocumentSubmissionStatus.Waived;
        ReviewedByUserId = reviewerUserId;
        ReviewedAtUtc = DateTimeOffset.UtcNow;
        ReviewNotes = string.IsNullOrWhiteSpace(notes) ? "Prórroga / exención registrada por dirección." : notes.Trim();
        Revision = Guid.CreateVersion7();
        MarkUpdated();
        return Result.Success();
    }
}
