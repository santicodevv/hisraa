using Hisraa.SharedKernel.Results;

namespace Hisraa.Modules.Modules.Students.Contracts;

public sealed record AdmissionApplicationDto(
    Guid Id,
    string Status,
    Guid AcademicYearId,
    string AcademicYearCode,
    Guid RequestedGradeLevelId,
    string RequestedGradeLevelName,
    string FirstName,
    string LastName,
    string FullName,
    DateOnly BirthDate,
    string Sex,
    string Nationality,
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
    string? Notes,
    IReadOnlyList<Guid> ReceivedRequirementIds,
    string? DecisionReason,
    DateTimeOffset? DecidedAtUtc,
    Guid? StudentId,
    string? StudentCode,
    DateTimeOffset CreatedAtUtc);

public sealed record UpsertAdmissionApplicationCommand(
    Guid AcademicYearId,
    Guid RequestedGradeLevelId,
    string FirstName,
    string LastName,
    DateOnly BirthDate,
    string? Sex,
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
    string? Notes,
    IReadOnlyList<Guid>? ReceivedRequirementIds);

public interface IAdmissionService
{
    Task<IReadOnlyList<AdmissionApplicationDto>> ListAsync(string? status, CancellationToken cancellationToken = default);

    Task<Result<AdmissionApplicationDto>> CreateAsync(Guid actorUserId, UpsertAdmissionApplicationCommand command, CancellationToken cancellationToken = default);

    Task<Result<AdmissionApplicationDto>> UpdateAsync(Guid actorUserId, Guid applicationId, UpsertAdmissionApplicationCommand command, CancellationToken cancellationToken = default);

    Task<Result<AdmissionApplicationDto>> AcceptAsync(Guid actorUserId, Guid applicationId, string studentCode, CancellationToken cancellationToken = default);

    Task<Result<AdmissionApplicationDto>> RejectAsync(Guid actorUserId, Guid applicationId, string reason, CancellationToken cancellationToken = default);
}
