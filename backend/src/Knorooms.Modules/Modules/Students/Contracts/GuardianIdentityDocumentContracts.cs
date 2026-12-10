using Knorooms.Modules.Modules.Files.Contracts;
using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Students.Contracts;

public sealed record GuardianIdentityFileDto(
    string Slot,
    Guid Id,
    string OriginalFileName,
    string ContentType,
    long SizeBytes,
    DateTimeOffset CreatedAtUtc);

public sealed record GuardianIdentityDocumentDto(
    Guid GuardianId,
    string Status,
    Guid? Version,
    IReadOnlyList<GuardianIdentityFileDto> Files,
    Guid? VerifiedByUserId,
    DateTimeOffset? VerifiedAtUtc);

public sealed record GuardianIdentityUploadFile(string OriginalFileName, Stream Content);

public sealed record GuardianIdentityUploadCommand(
    Guid? ExpectedVersion,
    GuardianIdentityUploadFile? Pdf,
    GuardianIdentityUploadFile? Front,
    GuardianIdentityUploadFile? Back);

public interface IGuardianIdentityDocumentService
{
    Task<Result<GuardianIdentityDocumentDto>> GetAsync(Guid guardianId, CancellationToken cancellationToken = default);
    Task<Result<GuardianIdentityDocumentDto>> ReplaceAsync(Guid actorUserId, Guid guardianId, GuardianIdentityUploadCommand command, CancellationToken cancellationToken = default);
    Task<Result<GuardianIdentityDocumentDto>> VerifyAsync(Guid actorUserId, Guid guardianId, Guid expectedVersion, CancellationToken cancellationToken = default);
    Task<Result<StoredFileDownload>> DownloadAsync(Guid guardianId, Guid fileId, CancellationToken cancellationToken = default);
}
