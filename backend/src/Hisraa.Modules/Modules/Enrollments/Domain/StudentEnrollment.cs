using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Enrollments.Domain;

public enum EnrollmentStatus
{
    PreEnrolled = 0,
    Active = 1,
    Transferred = 2,
    Withdrawn = 3,
    Promoted = 4,
    Admitted = 5,
    Repeated = 6
}

public enum EnrollmentAdmissionType
{
    NewAdmission = 1,
    Returning = 2,
    Transfer = 3
}

public enum ScholarshipStatus
{
    None = 0,
    Partial = 1,
    Full = 2
}

/// <summary>
/// Matrícula anual de un estudiante en una sección de un año escolar.
/// Incluye tipo de ingreso, condición de repitencia, beca y procedencia escolar para colegios RD.
/// </summary>
public sealed class StudentEnrollment : TenantScopedEntity
{
    public Guid StudentId { get; private set; }

    public Guid AcademicYearId { get; private set; }

    public Guid SectionId { get; private set; }

    public EnrollmentStatus Status { get; private set; } = EnrollmentStatus.Active;

    public EnrollmentAdmissionType AdmissionType { get; private set; } = EnrollmentAdmissionType.NewAdmission;

    public bool IsRepeatingGrade { get; private set; }

    public ScholarshipStatus ScholarshipStatus { get; private set; } = ScholarshipStatus.None;

    public string? ScholarshipNotes { get; private set; }

    public string? PreviousSchoolName { get; private set; }

    public string? PreviousSchoolMinerdCode { get; private set; }

    public string? StatusReason { get; private set; }

    public DateTimeOffset? StatusChangedAtUtc { get; private set; }

    public DateTimeOffset EnrolledAtUtc { get; private set; }

    /// <summary>
    /// Técnica que cursa el estudiante este año (módulo "technical", grados Técnico-Profesional).
    /// Vive en la matrícula para conservar el historial de cada año.
    /// </summary>
    public Guid? TechnicalTrackId { get; private set; }

    private StudentEnrollment()
    {
    }

    public static Result<StudentEnrollment> Create(
        Guid tenantId,
        Guid studentId,
        Guid academicYearId,
        Guid sectionId,
        EnrollmentAdmissionType admissionType = EnrollmentAdmissionType.NewAdmission,
        bool isRepeatingGrade = false,
        ScholarshipStatus scholarshipStatus = ScholarshipStatus.None,
        string? scholarshipNotes = null,
        string? previousSchoolName = null,
        string? previousSchoolMinerdCode = null,
        EnrollmentStatus initialStatus = EnrollmentStatus.Active,
        Guid? technicalTrackId = null)
    {
        if (tenantId == Guid.Empty || studentId == Guid.Empty || academicYearId == Guid.Empty || sectionId == Guid.Empty)
        {
            return Result.Failure<StudentEnrollment>(Error.Validation(
                "Enrollment.InvalidIds",
                "TenantId, StudentId, AcademicYearId y SectionId son obligatorios."));
        }

        if (initialStatus is not (EnrollmentStatus.Active or EnrollmentStatus.PreEnrolled or EnrollmentStatus.Admitted))
        {
            return Result.Failure<StudentEnrollment>(Error.Validation(
                "Enrollment.InvalidInitialStatus",
                "Una matrícula nueva solo puede iniciar en estado Preinscrito, Admitido o Activo."));
        }

        return Result.Success(new StudentEnrollment
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            StudentId = studentId,
            AcademicYearId = academicYearId,
            SectionId = sectionId,
            Status = initialStatus,
            AdmissionType = admissionType,
            IsRepeatingGrade = isRepeatingGrade,
            ScholarshipStatus = scholarshipStatus,
            ScholarshipNotes = NormalizeOptional(scholarshipNotes, 200),
            PreviousSchoolName = NormalizeOptional(previousSchoolName, 160),
            PreviousSchoolMinerdCode = NormalizeOptional(previousSchoolMinerdCode, 32),
            EnrolledAtUtc = DateTimeOffset.UtcNow,
            TechnicalTrackId = technicalTrackId == Guid.Empty ? null : technicalTrackId
        });
    }

    /// <summary>Registra, cambia o quita la técnica. Las reglas de grado y cupo las valida el módulo de técnicas.</summary>
    public Result SetTechnicalTrack(Guid? technicalTrackId)
    {
        var normalized = technicalTrackId == Guid.Empty ? null : technicalTrackId;
        if (TechnicalTrackId == normalized)
        {
            return Result.Failure(Error.Conflict(
                "Enrollment.SameTechnicalTrack",
                "La matrícula ya tiene registrada esa técnica."));
        }

        TechnicalTrackId = normalized;
        MarkUpdated();
        return Result.Success();
    }

    public Result TransferToSection(Guid targetSectionId)
    {
        if (targetSectionId == Guid.Empty)
        {
            return Result.Failure(Error.Validation(
                "Enrollment.InvalidTargetSection",
                "Debe indicar la sección de destino para el traslado."));
        }

        if (Status != EnrollmentStatus.Active)
        {
            return Result.Failure(Error.Conflict(
                "Enrollment.NotActive",
                "Solo se pueden trasladar de sección matrículas que estén en estado Activo."));
        }

        if (SectionId == targetSectionId)
        {
            return Result.Failure(Error.Conflict(
                "Enrollment.SameSection",
                "El estudiante ya se encuentra matriculado en la sección indicada."));
        }

        SectionId = targetSectionId;
        MarkUpdated();
        return Result.Success();
    }

    public Result ChangeStatus(EnrollmentStatus targetStatus, string? reason = null)
    {
        if (Status == targetStatus)
        {
            return Result.Failure(Error.Conflict(
                "Enrollment.SameStatus",
                "La matrícula ya se encuentra en el estado indicado."));
        }

        if (targetStatus is EnrollmentStatus.Withdrawn or EnrollmentStatus.Transferred &&
            string.IsNullOrWhiteSpace(reason))
        {
            return Result.Failure(Error.Validation(
                "Enrollment.ReasonRequired",
                "Debe indicar un motivo para registrar un retiro o traslado externo."));
        }

        Status = targetStatus;
        StatusReason = NormalizeOptional(reason, 300);
        StatusChangedAtUtc = DateTimeOffset.UtcNow;
        MarkUpdated();
        return Result.Success();
    }

    public Result Withdraw(string? reason = null)
    {
        if (Status == EnrollmentStatus.Withdrawn)
        {
            return Result.Failure(Error.Conflict(
                "Enrollment.AlreadyWithdrawn",
                "La matrícula del estudiante ya figura como retirada."));
        }

        Status = EnrollmentStatus.Withdrawn;
        StatusReason = NormalizeOptional(reason, 300);
        StatusChangedAtUtc = DateTimeOffset.UtcNow;
        MarkUpdated();
        return Result.Success();
    }

    private static string? NormalizeOptional(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }
}
