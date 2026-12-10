using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Students.Domain;

public enum BiologicalSex
{
    Unspecified = 0,
    Female = 1,
    Male = 2
}

/// <summary>
/// Expediente permanente del estudiante dentro de una institución educativa.
/// No se duplica por cada año escolar; las matrículas anuales referencian este expediente.
/// </summary>
public sealed class StudentRecord : TenantScopedEntity
{
    public string StudentCode { get; private set; } = string.Empty;

    public string FirstName { get; private set; } = string.Empty;

    public string LastName { get; private set; } = string.Empty;

    public DateOnly BirthDate { get; private set; }

    public BiologicalSex Sex { get; private set; } = BiologicalSex.Unspecified;

    public string Nationality { get; private set; } = "Dominicana";

    public string? BirthPlace { get; private set; }

    public string? NationalIdNumber { get; private set; }

    public string? BirthCertificateReference { get; private set; }

    public string? SigerdExternalId { get; private set; }

    public string? Province { get; private set; }

    public string? Municipality { get; private set; }

    public string? Sector { get; private set; }

    public string? StreetAddress { get; private set; }

    public bool IsActive { get; private set; } = true;

    private StudentRecord()
    {
    }

    public static Result<StudentRecord> Create(
        Guid tenantId,
        string studentCode,
        string firstName,
        string lastName,
        DateOnly birthDate,
        string? sigerdExternalId = null,
        BiologicalSex sex = BiologicalSex.Unspecified,
        string? nationality = null,
        string? birthPlace = null,
        string? nationalIdNumber = null,
        string? birthCertificateReference = null,
        string? province = null,
        string? municipality = null,
        string? sector = null,
        string? streetAddress = null)
    {
        if (tenantId == Guid.Empty)
        {
            return Result.Failure<StudentRecord>(Error.Validation("Student.InvalidTenant", "TenantId is required."));
        }

        if (string.IsNullOrWhiteSpace(studentCode) || studentCode.Trim().Length > 32)
        {
            return Result.Failure<StudentRecord>(Error.Validation("Student.InvalidCode", "El código de expediente estudiantil es obligatorio (máx. 32 caracteres)."));
        }

        if (string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName))
        {
            return Result.Failure<StudentRecord>(Error.Validation("Student.InvalidName", "Nombre y apellidos del estudiante son obligatorios."));
        }

        return Result.Success(new StudentRecord
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            StudentCode = studentCode.Trim().ToUpperInvariant(),
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            BirthDate = birthDate,
            Sex = sex,
            Nationality = string.IsNullOrWhiteSpace(nationality) ? "Dominicana" : nationality.Trim(),
            BirthPlace = NormalizeOptional(birthPlace, 160),
            NationalIdNumber = NormalizeOptional(nationalIdNumber, 32),
            BirthCertificateReference = NormalizeOptional(birthCertificateReference, 120),
            SigerdExternalId = NormalizeOptional(sigerdExternalId, 64),
            Province = NormalizeOptional(province, 64),
            Municipality = NormalizeOptional(municipality, 64),
            Sector = NormalizeOptional(sector, 80),
            StreetAddress = NormalizeOptional(streetAddress, 200),
            IsActive = true
        });
    }

    public Result UpdateProfile(
        string firstName,
        string lastName,
        DateOnly birthDate,
        string? sigerdExternalId,
        BiologicalSex sex,
        string? nationality,
        string? birthPlace,
        string? nationalIdNumber,
        string? birthCertificateReference,
        string? province,
        string? municipality,
        string? sector,
        string? streetAddress)
    {
        if (string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName))
        {
            return Result.Failure(Error.Validation("Student.InvalidName", "Nombre y apellidos del estudiante son obligatorios."));
        }

        FirstName = firstName.Trim();
        LastName = lastName.Trim();
        BirthDate = birthDate;
        Sex = sex;
        Nationality = string.IsNullOrWhiteSpace(nationality) ? "Dominicana" : nationality.Trim();
        BirthPlace = NormalizeOptional(birthPlace, 160);
        NationalIdNumber = NormalizeOptional(nationalIdNumber, 32);
        BirthCertificateReference = NormalizeOptional(birthCertificateReference, 120);
        SigerdExternalId = NormalizeOptional(sigerdExternalId, 64);
        Province = NormalizeOptional(province, 64);
        Municipality = NormalizeOptional(municipality, 64);
        Sector = NormalizeOptional(sector, 80);
        StreetAddress = NormalizeOptional(streetAddress, 200);
        MarkUpdated();
        return Result.Success();
    }

    public Result Deactivate()
    {
        if (!IsActive)
        {
            return Result.Failure(Error.Conflict(
                "Student.AlreadyInactive",
                "El expediente estudiantil ya se encuentra inactivo."));
        }

        IsActive = false;
        MarkUpdated();
        return Result.Success();
    }

    public Result Activate()
    {
        if (IsActive)
        {
            return Result.Failure(Error.Conflict(
                "Student.AlreadyActive",
                "El expediente estudiantil ya se encuentra activo."));
        }

        IsActive = true;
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

/// <summary>
/// Responsable o tutor familiar registrado en el colegio.
/// El correo es opcional para soportar realidades escolares de República Dominicana.
/// </summary>
public sealed class Guardian : TenantScopedEntity
{
    public string FullName { get; private set; } = string.Empty;

    public string? Email { get; private set; }

    public string? PhoneNumber { get; private set; }

    public string? SecondaryPhoneNumber { get; private set; }

    public string? NationalIdNumber { get; private set; }

    public string? Occupation { get; private set; }

    public string? Workplace { get; private set; }

    public Guid? UserAccountId { get; private set; }

    private Guardian()
    {
    }

    public static Result<Guardian> Create(
        Guid tenantId,
        string fullName,
        string? email = null,
        string? phoneNumber = null,
        Guid? userAccountId = null,
        string? nationalIdNumber = null,
        string? secondaryPhoneNumber = null,
        string? occupation = null,
        string? workplace = null)
    {
        if (tenantId == Guid.Empty)
        {
            return Result.Failure<Guardian>(Error.Validation("Guardian.InvalidTenant", "TenantId is required."));
        }

        if (string.IsNullOrWhiteSpace(fullName))
        {
            return Result.Failure<Guardian>(Error.Validation("Guardian.InvalidName", "El nombre del responsable es obligatorio."));
        }

        string? normalizedEmail = null;
        if (!string.IsNullOrWhiteSpace(email))
        {
            var trimmed = email.Trim().ToLowerInvariant();
            if (!trimmed.Contains('@', StringComparison.Ordinal))
            {
                return Result.Failure<Guardian>(Error.Validation("Guardian.InvalidEmail", "El correo del responsable no tiene un formato válido."));
            }

            normalizedEmail = trimmed;
        }

        return Result.Success(new Guardian
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            FullName = fullName.Trim(),
            Email = normalizedEmail,
            PhoneNumber = NormalizeOptional(phoneNumber, 32),
            SecondaryPhoneNumber = NormalizeOptional(secondaryPhoneNumber, 32),
            NationalIdNumber = NormalizeOptional(nationalIdNumber, 32),
            Occupation = NormalizeOptional(occupation, 100),
            Workplace = NormalizeOptional(workplace, 120),
            UserAccountId = userAccountId
        });
    }

    public Result Update(
        string fullName,
        string? email,
        string? phoneNumber,
        string? nationalIdNumber,
        string? secondaryPhoneNumber,
        string? occupation,
        string? workplace)
    {
        if (string.IsNullOrWhiteSpace(fullName))
        {
            return Result.Failure(Error.Validation("Guardian.InvalidName", "El nombre del responsable es obligatorio."));
        }

        string? normalizedEmail = null;
        if (!string.IsNullOrWhiteSpace(email))
        {
            var trimmed = email.Trim().ToLowerInvariant();
            if (!trimmed.Contains('@', StringComparison.Ordinal))
            {
                return Result.Failure(Error.Validation("Guardian.InvalidEmail", "El correo del responsable no tiene un formato válido."));
            }

            normalizedEmail = trimmed;
        }

        FullName = fullName.Trim();
        Email = normalizedEmail;
        PhoneNumber = NormalizeOptional(phoneNumber, 32);
        SecondaryPhoneNumber = NormalizeOptional(secondaryPhoneNumber, 32);
        NationalIdNumber = NormalizeOptional(nationalIdNumber, 32);
        Occupation = NormalizeOptional(occupation, 100);
        Workplace = NormalizeOptional(workplace, 120);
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

/// <summary>
/// Vínculo familiar granular entre responsable y estudiante (seguimiento académico, responsabilidad de pago, recogida).
/// </summary>
public sealed class StudentGuardianLink : TenantScopedEntity
{
    public Guid StudentId { get; private set; }

    public Guid GuardianId { get; private set; }

    public string RelationshipType { get; private set; } = string.Empty;

    public bool HasAcademicAccess { get; private set; }

    public bool HasFinancialResponsibility { get; private set; }

    public bool HasPickupAuthorization { get; private set; }

    private StudentGuardianLink()
    {
    }

    public static Result<StudentGuardianLink> Create(
        Guid tenantId,
        Guid studentId,
        Guid guardianId,
        string relationshipType,
        bool hasAcademicAccess,
        bool hasFinancialResponsibility,
        bool hasPickupAuthorization)
    {
        if (tenantId == Guid.Empty || studentId == Guid.Empty || guardianId == Guid.Empty)
        {
            return Result.Failure<StudentGuardianLink>(Error.Validation("StudentGuardian.InvalidIds", "TenantId, StudentId y GuardianId son obligatorios."));
        }

        if (string.IsNullOrWhiteSpace(relationshipType))
        {
            return Result.Failure<StudentGuardianLink>(Error.Validation("StudentGuardian.InvalidRelationship", "El parentesco o tipo de vínculo es obligatorio."));
        }

        return Result.Success(new StudentGuardianLink
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            StudentId = studentId,
            GuardianId = guardianId,
            RelationshipType = relationshipType.Trim(),
            HasAcademicAccess = hasAcademicAccess,
            HasFinancialResponsibility = hasFinancialResponsibility,
            HasPickupAuthorization = hasPickupAuthorization
        });
    }
}
