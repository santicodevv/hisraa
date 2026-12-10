using Knorooms.SharedKernel.Results;

namespace Knorooms.Modules.Modules.Identity.Contracts;

/// <summary>
/// Resultado de autenticación por contraseña: o bien entrega tokens definitivos,
/// o bien exige completar el segundo factor (TOTP / código de recuperación).
/// </summary>
public sealed record LoginOutcomeDto(
    bool MfaRequired,
    IssuedTokensDto? Tokens,
    string? ChallengeToken,
    DateTimeOffset? ChallengeExpiresAtUtc);

public sealed record MfaStatusDto(
    bool IsEnabled,
    DateTimeOffset? EnrolledAtUtc,
    int RemainingRecoveryCodesCount);

public sealed record MfaSetupDto(
    string ManualEntryKey,
    string OtpauthUri,
    string Issuer,
    string AccountName);

public sealed record MfaEnabledResultDto(
    IReadOnlyList<string> RecoveryCodes,
    IssuedTokensDto Tokens);

public sealed record MfaRecoveryCodesDto(
    IReadOnlyList<string> RecoveryCodes);

public interface IMfaService
{
    Task<MfaStatusDto?> GetStatusAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<Result<MfaSetupDto>> BeginSetupAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<Result<MfaEnabledResultDto>> EnableAsync(
        Guid userId,
        string totpCode,
        CancellationToken cancellationToken = default);

    Task<Result> DisableAsync(
        Guid userId,
        string currentPassword,
        string code,
        CancellationToken cancellationToken = default);

    Task<Result<MfaRecoveryCodesDto>> RegenerateRecoveryCodesAsync(
        Guid userId,
        string currentPassword,
        string code,
        CancellationToken cancellationToken = default);

    Task<Result<IssuedTokensDto>> VerifyLoginChallengeAsync(
        string challengeToken,
        string code,
        CancellationToken cancellationToken = default);
}
