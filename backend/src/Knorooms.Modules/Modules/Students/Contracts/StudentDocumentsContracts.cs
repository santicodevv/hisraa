using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Students.Contracts;

public sealed record DocumentRequirementDto(
    Guid Id,
    string DocumentTypeCode,
    string DisplayName,
    string? Description,
    string Scope,
    string AppliesToStage,
    string AppliesToAdmissionType,
    bool IsMandatory,
    bool IsActive);

public sealed record StudentDocumentChecklistItemDto(
    Guid RequirementId,
    string DocumentTypeCode,
    string DisplayName,
    string? Description,
    string Scope,
    bool IsMandatory,
    Guid? SubmissionId,
    Guid? EnrollmentId,
    Guid? StoredFileId,
    string? OriginalFileName,
    string? ContentType,
    long? SizeBytes,
    string Status,
    Guid? Revision,
    DateTimeOffset? ReviewedAtUtc,
    string? ReviewNotes,
    DateOnly? ExpiresAtDate,
    DateTimeOffset? UpdatedAtUtc);

public sealed record StudentDocumentChecklistDto(
    Guid StudentId,
    Guid? EnrollmentId,
    int MandatoryTotal,
    int MandatoryCompleted,
    int UploadedCount,
    int VerifiedCount,
    IReadOnlyList<StudentDocumentChecklistItemDto> Items);

public sealed record UpsertDocumentRequirementCommand(
    string DocumentTypeCode,
    string DisplayName,
    string? Description,
    string Scope,
    string AppliesToStage,
    string AppliesToAdmissionType,
    bool IsMandatory,
    bool IsActive = true);

public sealed record UploadStudentDocumentCommand(
    Guid StudentId,
    Guid RequirementId,
    Guid? EnrollmentId,
    string OriginalFileName,
    string ContentType,
    Stream Content,
    long LengthBytes,
    DateOnly? ExpiresAtDate = null);

public sealed record ReviewStudentDocumentCommand(
    Guid StudentId,
    Guid RequirementId,
    Guid? EnrollmentId,
    string Decision,
    string? Notes,
    Guid? ExpectedRevision);

public sealed record StudentDocumentFileDownloadDto(
    string OriginalFileName,
    string ContentType,
    Stream Content);

public interface IStudentDocumentService
{
    Task<IReadOnlyList<DocumentRequirementDto>> ListRequirementsAsync(
        CancellationToken cancellationToken = default);

    Task<Result<DocumentRequirementDto>> CreateRequirementAsync(
        Guid actorUserId,
        UpsertDocumentRequirementCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<DocumentRequirementDto>> UpdateRequirementAsync(
        Guid actorUserId,
        Guid requirementId,
        UpsertDocumentRequirementCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<StudentDocumentChecklistDto>> GetStudentChecklistAsync(
        Guid studentId,
        Guid? enrollmentId = null,
        CancellationToken cancellationToken = default);

    Task<Result<StudentDocumentChecklistItemDto>> UploadDocumentAsync(
        Guid actorUserId,
        UploadStudentDocumentCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<StudentDocumentChecklistItemDto>> ReviewDocumentAsync(
        Guid actorUserId,
        ReviewStudentDocumentCommand command,
        CancellationToken cancellationToken = default);

    Task<Result<StudentDocumentFileDownloadDto>> DownloadDocumentFileAsync(
        Guid studentId,
        Guid submissionId,
        CancellationToken cancellationToken = default);
}
