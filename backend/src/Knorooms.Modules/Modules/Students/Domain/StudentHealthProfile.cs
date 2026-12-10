using Knorooms.SharedKernel.Domain;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Students.Domain;

/// <summary>
/// Perfil de salud y contacto de emergencia del estudiante (1:1 con StudentRecord).
/// Aislado en tabla propia con RLS estricto para proteger datos médicos sensibles.
/// </summary>
public sealed class StudentHealthProfile : TenantScopedEntity
{
    public Guid StudentId { get; private set; }

    public string? BloodType { get; private set; }

    public string? InsuranceProvider { get; private set; }

    public string? InsurancePolicyNumber { get; private set; }

    public string? Allergies { get; private set; }

    public string? MedicalConditions { get; private set; }

    public string? SpecialEducationalNeeds { get; private set; }

    public string? EmergencyContactName { get; private set; }

    public string? EmergencyContactRelationship { get; private set; }

    public string? EmergencyContactPhone { get; private set; }

    private StudentHealthProfile()
    {
    }

    public static Result<StudentHealthProfile> Create(
        Guid tenantId,
        Guid studentId,
        string? bloodType,
        string? insuranceProvider,
        string? insurancePolicyNumber,
        string? allergies,
        string? medicalConditions,
        string? specialEducationalNeeds,
        string? emergencyContactName,
        string? emergencyContactRelationship,
        string? emergencyContactPhone)
    {
        if (tenantId == Guid.Empty || studentId == Guid.Empty)
        {
            return Result.Failure<StudentHealthProfile>(
                Error.Validation("StudentHealth.InvalidIds", "TenantId y StudentId son obligatorios."));
        }

        var profile = new StudentHealthProfile
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            StudentId = studentId
        };

        profile.Update(
            bloodType,
            insuranceProvider,
            insurancePolicyNumber,
            allergies,
            medicalConditions,
            specialEducationalNeeds,
            emergencyContactName,
            emergencyContactRelationship,
            emergencyContactPhone);

        return Result.Success(profile);
    }

    public void Update(
        string? bloodType,
        string? insuranceProvider,
        string? insurancePolicyNumber,
        string? allergies,
        string? medicalConditions,
        string? specialEducationalNeeds,
        string? emergencyContactName,
        string? emergencyContactRelationship,
        string? emergencyContactPhone)
    {
        BloodType = Normalize(bloodType, 8);
        InsuranceProvider = Normalize(insuranceProvider, 80);
        InsurancePolicyNumber = Normalize(insurancePolicyNumber, 64);
        Allergies = Normalize(allergies, 500);
        MedicalConditions = Normalize(medicalConditions, 500);
        SpecialEducationalNeeds = Normalize(specialEducationalNeeds, 500);
        EmergencyContactName = Normalize(emergencyContactName, 120);
        EmergencyContactRelationship = Normalize(emergencyContactRelationship, 64);
        EmergencyContactPhone = Normalize(emergencyContactPhone, 32);
        MarkUpdated();
    }

    private static string? Normalize(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }
}
