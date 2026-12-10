using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Tenants.Contracts;

public sealed record InstitutionProfileDto(
    Guid Id, string Slug, string Name, string Status, string ContactName,
    string ContactEmail, string Phone, string Address, string CenterCode,
    string LogoUrl, string TimeZoneId, string OnboardingOwner, bool WelcomeMeetingCompleted,
    string OnboardingNotes, uint Version);

public sealed record UpdateInstitutionProfileCommand(
    string Name, string ContactName, string ContactEmail, string Phone, string Address,
    string CenterCode, string LogoUrl, string TimeZoneId, string OnboardingOwner,
    bool WelcomeMeetingCompleted, string OnboardingNotes, uint Version);

public sealed record TenantSettingsProfileDto(
    string Name,
    string Slug,
    string ContactEmail,
    string Phone,
    string Address,
    uint Version,
    string LogoUrl = "");

public sealed record InstitutionLogoDownloadDto(
    string OriginalFileName,
    string ContentType,
    Stream Content);

public sealed record UpdateTenantSettingsProfileCommand(
    string Name,
    string? ContactEmail,
    string? Phone,
    string? Address,
    uint Version);

public interface IInstitutionProfileService
{
    Task<Result<InstitutionProfileDto>> GetAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<InstitutionProfileDto>> UpdateAsync(Guid id, Guid actorUserId,
        UpdateInstitutionProfileCommand command, CancellationToken cancellationToken = default);
    Task<Result<TenantSettingsProfileDto>> GetCurrentTenantSettingsAsync(CancellationToken cancellationToken = default);
    Task<Result<TenantSettingsProfileDto>> UpdateCurrentTenantSettingsAsync(
        Guid actorUserId,
        UpdateTenantSettingsProfileCommand command,
        CancellationToken cancellationToken = default);
    Task<Result<TenantSettingsProfileDto>> UploadCurrentTenantLogoAsync(
        Guid actorUserId,
        string originalFileName,
        Stream content,
        CancellationToken cancellationToken = default);
    Task<Result<InstitutionLogoDownloadDto>> DownloadCurrentTenantLogoAsync(
        CancellationToken cancellationToken = default);
    Task<Result<TenantSettingsProfileDto>> DeleteCurrentTenantLogoAsync(
        Guid actorUserId,
        CancellationToken cancellationToken = default);
}
