using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Students.Contracts;

public sealed record StudentGuardianSummaryDto(
    Guid LinkId,
    Guid GuardianId,
    string FullName,
    string? Email,
    string? PhoneNumber,
    string RelationshipType,
    bool HasAcademicAccess,
    bool HasFinancialResponsibility,
    bool HasPickupAuthorization,
    string? NationalIdNumber = null,
    string? SecondaryPhoneNumber = null,
    string? Occupation = null,
    string? Workplace = null);

public sealed record StudentEnrollmentSummaryDto(
    Guid EnrollmentId,
    Guid AcademicYearId,
    string AcademicYearCode,
    Guid SectionId,
    string SectionCode,
    string GradeLevelCode,
    string GradeLevelName,
    string Status,
    Guid? TechnicalTrackId = null,
    string? TechnicalTrackName = null,
    bool RequiresTechnicalTrack = false);

public sealed record StudentDto(
    Guid Id,
    string StudentCode,
    string FirstName,
    string LastName,
    string FullName,
    DateOnly BirthDate,
    string? SigerdExternalId,
    bool IsActive,
    IReadOnlyList<StudentGuardianSummaryDto> Guardians,
    StudentEnrollmentSummaryDto? LatestEnrollment,
    DateTimeOffset CreatedAtUtc,
    string Sex = "Unspecified",
    string Nationality = "Dominicana",
    string? BirthPlace = null,
    string? NationalIdNumber = null,
    string? BirthCertificateReference = null,
    string? Province = null,
    string? Municipality = null,
    string? Sector = null,
    string? StreetAddress = null);

public sealed record StudentHealthProfileDto(
    Guid StudentId,
    string? BloodType,
    string? InsuranceProvider,
    string? InsurancePolicyNumber,
    string? Allergies,
    string? MedicalConditions,
    string? SpecialEducationalNeeds,
    string? EmergencyContactName,
    string? EmergencyContactRelationship,
    string? EmergencyContactPhone,
    DateTimeOffset? UpdatedAtUtc);

public sealed record GuardianDto(
    Guid Id,
    string FullName,
    string? Email,
    string? PhoneNumber,
    Guid? UserAccountId,
    int LinkedStudentsCount,
    DateTimeOffset CreatedAtUtc,
    string? NationalIdNumber = null,
    string? SecondaryPhoneNumber = null,
    string? Occupation = null,
    string? Workplace = null);

public sealed record StudentDirectoryOverviewDto(
    IReadOnlyList<StudentDto> Students,
    IReadOnlyList<GuardianDto> Guardians);

public sealed record StudentQuickSearchItemDto(
    Guid Id,
    string StudentCode,
    string FullName,
    bool IsActive,
    string? PrimaryGuardianName,
    string? LatestSectionLabel);

public sealed record CreateStudentCommand(
    string StudentCode,
    string FirstName,
    string LastName,
    DateOnly BirthDate,
    string? SigerdExternalId,
    string? Sex = null,
    string? Nationality = null,
    string? BirthPlace = null,
    string? NationalIdNumber = null,
    string? BirthCertificateReference = null,
    string? Province = null,
    string? Municipality = null,
    string? Sector = null,
    string? StreetAddress = null);

public sealed record UpdateStudentCommand(
    string FirstName,
    string LastName,
    DateOnly BirthDate,
    string? SigerdExternalId,
    string? Sex = null,
    string? Nationality = null,
    string? BirthPlace = null,
    string? NationalIdNumber = null,
    string? BirthCertificateReference = null,
    string? Province = null,
    string? Municipality = null,
    string? Sector = null,
    string? StreetAddress = null);

public sealed record UpsertStudentHealthProfileCommand(
    string? BloodType,
    string? InsuranceProvider,
    string? InsurancePolicyNumber,
    string? Allergies,
    string? MedicalConditions,
    string? SpecialEducationalNeeds,
    string? EmergencyContactName,
    string? EmergencyContactRelationship,
    string? EmergencyContactPhone);

public sealed record CreateGuardianCommand(
    string FullName,
    string? Email,
    string? PhoneNumber,
    string? NationalIdNumber = null,
    string? SecondaryPhoneNumber = null,
    string? Occupation = null,
    string? Workplace = null);

public sealed record UpdateGuardianCommand(
    string FullName,
    string? Email,
    string? PhoneNumber,
    string? NationalIdNumber = null,
    string? SecondaryPhoneNumber = null,
    string? Occupation = null,
    string? Workplace = null);

public sealed record LinkStudentGuardianCommand(
    Guid StudentId,
    Guid GuardianId,
    string RelationshipType,
    bool HasAcademicAccess,
    bool HasFinancialResponsibility,
    bool HasPickupAuthorization);

public sealed record BulkStudentImportRow(
    int RowNumber,
    string StudentCode,
    string FirstName,
    string LastName,
    string BirthDate,
    string? SigerdExternalId = null,
    string? Sex = null,
    string? Nationality = null,
    string? Province = null,
    string? Municipality = null,
    string? Sector = null,
    string? StreetAddress = null);

public sealed record BulkStudentImportCommand(
    bool DryRun,
    Guid? SectionId,
    IReadOnlyList<BulkStudentImportRow> Rows);

public sealed record BulkStudentImportRowResult(
    int RowNumber,
    string StudentCode,
    string FullName,
    string Status,
    string? Message);

public sealed record BulkStudentImportResultDto(
    bool DryRun,
    int TotalRows,
    int ValidCount,
    int ErrorCount,
    int ImportedCount,
    int EnrolledCount,
    IReadOnlyList<BulkStudentImportRowResult> Rows);

public interface IStudentDirectoryService
{
    Task<StudentDirectoryOverviewDto> GetOverviewAsync(
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<StudentDto>> ListStudentsAsync(
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<StudentQuickSearchItemDto>> SearchStudentsAsync(
        string? query,
        int limit = 8,
        CancellationToken cancellationToken = default);

    Task<Result<StudentDto>> CreateStudentAsync(
        Guid actorUserId,
        CreateStudentCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<StudentDto>> UpdateStudentAsync(
        Guid actorUserId,
        Guid studentId,
        UpdateStudentCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<StudentHealthProfileDto>> GetHealthProfileAsync(
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<Result<StudentHealthProfileDto>> UpsertHealthProfileAsync(
        Guid actorUserId,
        Guid studentId,
        UpsertStudentHealthProfileCommand command,
        CancellationToken cancellationToken = default);

    Task<Result> DeactivateStudentAsync(
        Guid actorUserId,
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<Result> ActivateStudentAsync(
        Guid actorUserId,
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<GuardianDto>> ListGuardiansAsync(
        CancellationToken cancellationToken = default);

    Task<Result<GuardianDto>> CreateGuardianAsync(
        Guid actorUserId,
        CreateGuardianCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<GuardianDto>> UpdateGuardianAsync(
        Guid actorUserId,
        Guid guardianId,
        UpdateGuardianCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<StudentGuardianSummaryDto>> LinkGuardianAsync(
        Guid actorUserId,
        LinkStudentGuardianCommand command,
        CancellationToken cancellationToken = default);

    Task<Result> UnlinkGuardianAsync(
        Guid actorUserId,
        Guid studentId,
        Guid guardianId,
        CancellationToken cancellationToken = default);

    Task<Result<BulkStudentImportResultDto>> ImportStudentsAsync(
        Guid actorUserId,
        BulkStudentImportCommand command,
        CancellationToken cancellationToken = default);
}
