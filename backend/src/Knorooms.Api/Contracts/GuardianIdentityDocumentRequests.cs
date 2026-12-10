namespace Knorooms.Api.Contracts;

public sealed class GuardianIdentityDocumentUploadRequest
{
    public Guid? ExpectedVersion { get; init; }
    public IFormFile? Pdf { get; init; }
    public IFormFile? Front { get; init; }
    public IFormFile? Back { get; init; }
}

public sealed record VerifyGuardianIdentityDocumentRequest(Guid ExpectedVersion);
