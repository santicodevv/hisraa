using Hisraa.SharedKernel.Domain;
using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Students.Domain;

public enum AdmissionApplicationStatus
{
    Pending = 1,
    Accepted = 2,
    Rejected = 3
}

/// <summary>Datos personales del solicitante tal como los entrega el tutor el día de inscripción.</summary>
public sealed record AdmissionApplicantData(
    string FirstName,
    string LastName,
    DateOnly BirthDate,
    BiologicalSex Sex,
    string? Nationality,
    string? BirthPlace,
    string? NationalIdNumber,
    string? Province,
    string? Municipality,
    string? Sector,
    string? StreetAddress,
    string? PreviousSchoolName,
    string? PreviousSchoolCode,
    string GuardianFullName,
    string GuardianRelationship,
    string? GuardianPhoneNumber,
    string? GuardianEmail,
    string? GuardianNationalIdNumber,
    string? Notes);

/// <summary>
/// Solicitud de inscripción de un estudiante nuevo (RD). Al aceptarse se crea el expediente estudiantil.
/// Los documentos pendientes no bloquean la solicitud (MINERD: la falta de acta no impide inscribir).
/// </summary>
public sealed class AdmissionApplication : TenantScopedEntity
{
    public Guid AcademicYearId { get; private set; }
    public Guid RequestedGradeLevelId { get; private set; }
    public AdmissionApplicationStatus Status { get; private set; } = AdmissionApplicationStatus.Pending;
    public string FirstName { get; private set; } = string.Empty;
    public string LastName { get; private set; } = string.Empty;
    public DateOnly BirthDate { get; private set; }
    public BiologicalSex Sex { get; private set; } = BiologicalSex.Unspecified;
    public string Nationality { get; private set; } = "Dominicana";
    public string? BirthPlace { get; private set; }
    public string? NationalIdNumber { get; private set; }
    public string? Province { get; private set; }
    public string? Municipality { get; private set; }
    public string? Sector { get; private set; }
    public string? StreetAddress { get; private set; }
    public string? PreviousSchoolName { get; private set; }
    public string? PreviousSchoolCode { get; private set; }
    public string GuardianFullName { get; private set; } = string.Empty;
    public string GuardianRelationship { get; private set; } = string.Empty;
    public string? GuardianPhoneNumber { get; private set; }
    public string? GuardianEmail { get; private set; }
    public string? GuardianNationalIdNumber { get; private set; }
    public string? Notes { get; private set; }
    public List<Guid> ReceivedRequirementIds { get; private set; } = [];
    public Guid CreatedByUserId { get; private set; }
    public Guid? DecidedByUserId { get; private set; }
    public DateTimeOffset? DecidedAtUtc { get; private set; }
    public string? DecisionReason { get; private set; }
    public Guid? StudentId { get; private set; }

    private AdmissionApplication()
    {
    }

    public static Result<AdmissionApplication> Create(
        Guid tenantId,
        Guid academicYearId,
        Guid requestedGradeLevelId,
        AdmissionApplicantData data,
        IEnumerable<Guid> receivedRequirementIds,
        Guid createdByUserId)
    {
        if (tenantId == Guid.Empty || academicYearId == Guid.Empty || requestedGradeLevelId == Guid.Empty || createdByUserId == Guid.Empty)
        {
            return Result.Failure<AdmissionApplication>(Error.Validation("Admission.InvalidIds", "Año escolar y grado solicitado son obligatorios."));
        }

        var application = new AdmissionApplication
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            CreatedByUserId = createdByUserId
        };
        var applied = application.Apply(academicYearId, requestedGradeLevelId, data, receivedRequirementIds);
        return applied.IsFailure ? Result.Failure<AdmissionApplication>(applied.Error) : Result.Success(application);
    }

    public Result Update(Guid academicYearId, Guid requestedGradeLevelId, AdmissionApplicantData data, IEnumerable<Guid> receivedRequirementIds)
    {
        if (Status != AdmissionApplicationStatus.Pending)
        {
            return Result.Failure(NotPending());
        }

        var applied = Apply(academicYearId, requestedGradeLevelId, data, receivedRequirementIds);
        if (applied.IsSuccess)
        {
            MarkUpdated();
        }

        return applied;
    }

    public Result Accept(Guid studentId, Guid actorUserId)
    {
        if (Status != AdmissionApplicationStatus.Pending)
        {
            return Result.Failure(NotPending());
        }

        Status = AdmissionApplicationStatus.Accepted;
        StudentId = studentId;
        DecidedByUserId = actorUserId;
        DecidedAtUtc = DateTimeOffset.UtcNow;
        DecisionReason = null;
        MarkUpdated();
        return Result.Success();
    }

    public Result Reject(string reason, Guid actorUserId)
    {
        if (Status != AdmissionApplicationStatus.Pending)
        {
            return Result.Failure(NotPending());
        }

        if (string.IsNullOrWhiteSpace(reason) || reason.Trim().Length < 5)
        {
            return Result.Failure(Error.Validation("Admission.ReasonRequired", "Indica el motivo del rechazo (mínimo 5 caracteres)."));
        }

        Status = AdmissionApplicationStatus.Rejected;
        DecidedByUserId = actorUserId;
        DecidedAtUtc = DateTimeOffset.UtcNow;
        DecisionReason = Truncate(reason.Trim(), 500);
        MarkUpdated();
        return Result.Success();
    }

    private Result Apply(Guid academicYearId, Guid requestedGradeLevelId, AdmissionApplicantData data, IEnumerable<Guid> receivedRequirementIds)
    {
        if (academicYearId == Guid.Empty || requestedGradeLevelId == Guid.Empty)
        {
            return Result.Failure(Error.Validation("Admission.InvalidIds", "Año escolar y grado solicitado son obligatorios."));
        }

        if (string.IsNullOrWhiteSpace(data.FirstName) || string.IsNullOrWhiteSpace(data.LastName))
        {
            return Result.Failure(Error.Validation("Admission.InvalidName", "Nombres y apellidos del estudiante son obligatorios."));
        }

        if (string.IsNullOrWhiteSpace(data.GuardianFullName) || string.IsNullOrWhiteSpace(data.GuardianRelationship))
        {
            return Result.Failure(Error.Validation("Admission.InvalidGuardian", "El nombre y el parentesco del tutor son obligatorios."));
        }

        if (string.IsNullOrWhiteSpace(data.GuardianPhoneNumber) && string.IsNullOrWhiteSpace(data.GuardianEmail))
        {
            return Result.Failure(Error.Validation("Admission.GuardianContactRequired", "Indica al menos un teléfono o correo del tutor."));
        }

        string? email = null;
        if (!string.IsNullOrWhiteSpace(data.GuardianEmail))
        {
            email = data.GuardianEmail.Trim().ToLowerInvariant();
            if (!email.Contains('@', StringComparison.Ordinal) || email.Length > 254)
            {
                return Result.Failure(Error.Validation("Admission.InvalidEmail", "El correo del tutor no tiene un formato válido."));
            }
        }

        AcademicYearId = academicYearId;
        RequestedGradeLevelId = requestedGradeLevelId;
        FirstName = Truncate(data.FirstName.Trim(), 120);
        LastName = Truncate(data.LastName.Trim(), 120);
        BirthDate = data.BirthDate;
        Sex = data.Sex;
        Nationality = string.IsNullOrWhiteSpace(data.Nationality) ? "Dominicana" : Truncate(data.Nationality.Trim(), 64);
        BirthPlace = Optional(data.BirthPlace, 160);
        NationalIdNumber = Optional(data.NationalIdNumber, 32);
        Province = Optional(data.Province, 64);
        Municipality = Optional(data.Municipality, 64);
        Sector = Optional(data.Sector, 80);
        StreetAddress = Optional(data.StreetAddress, 200);
        PreviousSchoolName = Optional(data.PreviousSchoolName, 160);
        PreviousSchoolCode = Optional(data.PreviousSchoolCode, 32);
        GuardianFullName = Truncate(data.GuardianFullName.Trim(), 160);
        GuardianRelationship = Truncate(data.GuardianRelationship.Trim(), 40);
        GuardianPhoneNumber = Optional(data.GuardianPhoneNumber, 32);
        GuardianEmail = email;
        GuardianNationalIdNumber = Optional(data.GuardianNationalIdNumber, 32);
        Notes = Optional(data.Notes, 1000);
        ReceivedRequirementIds = receivedRequirementIds.Where(x => x != Guid.Empty).Distinct().ToList();
        return Result.Success();
    }

    private static Error NotPending() =>
        Error.Conflict("Admission.NotPending", "La solicitud ya fue decidida y no se puede modificar.");

    private static string? Optional(string? value, int max) =>
        string.IsNullOrWhiteSpace(value) ? null : Truncate(value.Trim(), max);

    private static string Truncate(string value, int max) => value.Length <= max ? value : value[..max];
}
